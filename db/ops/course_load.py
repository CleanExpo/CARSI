"""Load ONE course and its quiz on the live site from a GitHub job (GP-889).

Called only by .github/workflows/course-load.yml. Steps, in the order the workflow runs them:

  plan        no secret. The slug is one published course the page check can check, on main.
  quiz-check  no secret, no connection. The quiz seeder's own dry run accepts the course's quiz.
  load-check  no secret. The preview's numbers are digits, and main still has the same course.
  ca          DigitalOcean token. Saves the database's PUBLIC CA certificate to a file.
  preview     database login. Reads only: counts, then the importer's dry run.
  load        database login. Repeats the preview, stops on any difference, then writes.
  state       no secret. Says exactly how far the load got. Always runs.
  check       no secret. Reads the public course page until it shows the loaded course.

This repository and its logs are PUBLIC, and the importer and the quiz seeder print raw database
errors. So their output is captured and never printed: the only things that reach the log are
numbers read by strict patterns, facts about the course from this repository, and sentences from
REASONS below. That is an allow-list, not a scrub. main() catches everything else and prints the
exception's type name only.

The importer (scripts/import-course-safe.ts) and the quiz seeder (scripts/seed-all-quizzes.ts) run
unchanged and keep every one of their own refusals. No consent flag is ever passed to them.
"""
import base64
import hashlib
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import do_firewall  # noqa: E402
import dburl  # noqa: E402

CATALOG = "data/seed/courses-catalog.json"
APPROVALS = "data/seed/cec-approvals.json"
# If main has changed what decides or writes the load, the approved preview no longer describes it.
LOADER_FILES = ("scripts/import-course-safe.ts", "scripts/seed-all-quizzes.ts",
                "src/lib/lms/quiz-seed.ts", "src/lib/lms/quiz-explanation-carry.ts",
                "scripts/lib/old-credit-hold.mjs", "scripts/lib/local-database-only.mjs")
SITE = "https://carsi.com.au"

# Copies of three page rules. test_course_load.py fails if the page code stops matching them.
ONBOARDING_BRAND = "CARSI Maintenance Company Onboarding"  # src/lib/onboarding/enterprise.ts
ONBOARDING_SLUG = "floor-care-onboarding-operational-readiness"
CEC_SENTENCE = "A CARSI-issued credential — not an IICRC certification."  # CoursePublicDetail.tsx
CARSI_SENTENCE = "A CARSI course and a CARSI-issued credential."  # JsonLd.tsx

# Everything the load compares with the approved preview. Any difference stops the load.
NUMBERS = ("exists", "enrolments", "progress", "modules_add", "modules_update", "modules_remove",
           "lessons_add", "lessons_update", "lessons_remove", "lessons_differ",
           "quizzes", "questions")

REASONS = {
    "usage": "course_load.py was called with an unknown step.",
    "not-main": "This job runs only from main.",
    "bad-slug": "The course slug may contain only lower-case letters, digits and hyphens.",
    "unknown-course": "That slug is not exactly one course in data/seed/courses-catalog.json.",
    "not-published": "That course is not marked published (status and isPublished) in the "
                     "catalogue on main. Drafts are never loaded.",
    "no-modules": "That course has no modules or lessons in the catalogue, so loading it would "
                  "empty the live course.",
    "old-credit": "The old version of this course still earns IICRC credit, so its new lessons "
                  "cannot be loaded yet. The date is in priorPeriods in "
                  "data/seed/cec-approvals.json: from 10 am Brisbane (00:00 UTC) that day.",
    "no-public-page": "That is an organisation onboarding course. Its public page only redirects, "
                      "so the load could not be checked. Use the manual steps in the runbook.",
    "bad-price": "The course's price in the catalogue is not a plain amount.",
    "quiz-refused": "The quiz seeder refused this course's quiz: there is no approved quiz file "
                    "for it, the file is marked draft, or the file is not valid.",
    "quiz-unreadable": "The quiz seeder's preview could not be read, so nothing is assumed.",
    "bad-number": "A number handed over from the preview is missing or is not 1 to 9 digits.",
    "git-failed": "main could not be fetched and compared, so nothing is assumed.",
    "main-changed": "main now has a different version of this course, its quiz or the loading "
                    "scripts. Start a new run so the preview matches what would be loaded.",
    "no-token": "DIGITALOCEAN_TOKEN is not set in production-db.",
    "ca-failed": "The database's public CA certificate could not be read from DigitalOcean.",
    "no-login": "DATABASE_URL is missing or is not a format db/ops/dburl.py understands.",
    "count-failed": "The learner counts could not be read from the database.",
    "import-refused": "The importer refused this course in its preview. Nothing was written.",
    "import-unreadable": "The importer's preview could not be read, so nothing is assumed.",
    "counts-moved": "Learner progress changed while the preview was being read. Run it again.",
    "at-risk": "Loading this course would delete learner progress. This job never does that. "
               "Nothing was written.",
    "differs": "The live course or its learner counts have changed since the approved preview. "
               "Nothing was written. Start a new run.",
    "import-failed": "The importer did not confirm the course load. Its single transaction either "
                     "finished or left the course as it was; check the live course before "
                     "running again.",
    "quiz-failed": "The course was loaded, but its quiz step did not finish. Quiz lessons may not "
                   "open for learners. Start a new run for the same course to finish it.",
    "rows-fell": "After the load there are fewer enrolments, progress rows or quiz attempts for "
                 "this course than before it. Tell Phill now.",
    "page-wrong": "The live page does not show the loaded course.",
}

STATES = {
    "none": "Nothing was written.",
    "course-started": "The course step started, but its result is not confirmed.",
    "course-loaded": "The course was loaded. Its quiz was NOT finished.",
    "all-loaded": "The course and its quiz were loaded.",
}


class Stop(Exception):
    """A refusal. `key` picks a fixed sentence; nothing else is ever attached to it."""

    def __init__(self, key):
        super().__init__(key)
        self.key = key


# ---------------------------------------------------------------- output

def one_line(text):
    return re.sub(r"[\x00-\x1f\x7f\u2028\u2029]+", " ", str(text)).strip()


def md(text):
    """Course facts in a public Markdown summary: plain text only."""
    return re.sub(r"([\\`*_{}\[\]<>()#+!|~&@])", r"\\\1", one_line(text))


def summary(lines):
    for line in lines:
        print(line)
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n\n")


def temp(name):
    return os.path.join(os.environ.get("RUNNER_TEMP") or "/tmp", name)


def set_state(value):
    path = temp("course-load-state")
    with open(path + ".new", "w", encoding="utf-8") as f:
        f.write(value)
        f.flush()
        os.fsync(f.fileno())
    os.replace(path + ".new", path)


# ---------------------------------------------------------------- the course in this repository

def read_json(rel):
    with open(os.path.join(ROOT, rel), encoding="utf-8") as f:
        return json.load(f)


def slug_from_env():
    slug = os.environ.get("SLUG", "")
    if not re.fullmatch(r"[a-z0-9-]{1,200}", slug, flags=re.ASCII):
        raise Stop("bad-slug")
    return slug


def require_main():
    if os.environ.get("GITHUB_REF") != "refs/heads/main":
        raise Stop("not-main")


def find_course(catalog, slug):
    hits = [c for c in catalog["courses"] if c.get("slug") == slug]
    if len(hits) != 1:
        raise Stop("unknown-course")
    return hits[0]


def is_onboarding(course):
    brand = (course.get("meta") or {}).get("brand") or ""
    return (ONBOARDING_BRAND in (brand.strip(), (course.get("category") or "").strip())
            or course["slug"] == ONBOARDING_SLUG)


def price_of(course):
    try:
        price = Decimal(str(course["priceAud"]))
    except (InvalidOperation, KeyError):
        raise Stop("bad-price") from None
    if not price.is_finite() or price < 0:
        raise Stop("bad-price")
    return price


def old_credit_holds(approvals, slug, now=None):
    """True while a rewritten course's old approval is still in force: finishing it earns the old
    version's credit until 00:00 UTC on the end date. The same rule as
    scripts/lib/old-credit-hold.mjs. A date that cannot be read counts as still in force."""
    wanted = str(slug).strip().lower()
    now = now or datetime.now(timezone.utc)
    # A course listed twice is held if either entry holds it, whichever comes first.
    return any(entry_holds(entry, now) for entry in approvals.get("approvals") or []
               if str(entry.get("slug", "")).strip().lower() == wanted)


def entry_holds(entry, now):
    if entry.get("priorPeriods") is None:
        return False
    if entry.get("status") == "approved":  # a new approval lifts the hold only once it has started
        started = str(entry.get("approvedAt")).strip()
        try:
            start = datetime.strptime(started, "%Y-%m-%d")
            if start.strftime("%Y-%m-%d") == started and now >= start.replace(tzinfo=timezone.utc):
                return False
        except ValueError:
            pass
    periods = entry["priorPeriods"]
    # Empty or not a list: one period that cannot be read.
    for period in periods if isinstance(periods, list) and periods else [None]:
        text = str(period.get("expiresAt") if isinstance(period, dict) else None).strip()
        try:
            end = datetime.strptime(text, "%Y-%m-%d")
            if end.strftime("%Y-%m-%d") != text:  # "2020-1-3"
                return True
        except ValueError:
            return True
        if now < end.replace(tzinfo=timezone.utc):
            return True
    return False


def allowed_course():
    """The one course this run may touch. Every step calls this again; none trusts another job."""
    require_main()
    course = find_course(read_json(CATALOG), slug_from_env())
    if str(course.get("status", "")).strip().lower() != "published" \
            or course.get("isPublished") is not True:
        raise Stop("not-published")
    if not course.get("modules") or not any(m.get("lessons") for m in course["modules"]):
        raise Stop("no-modules")
    if is_onboarding(course):
        raise Stop("no-public-page")
    if old_credit_holds(read_json(APPROVALS), course["slug"]):
        raise Stop("old-credit")
    price_of(course)
    return course


def cec_entry(approvals, slug):
    for entry in approvals.get("approvals") or []:
        if str(entry.get("slug", "")).strip().lower() == slug:
            return entry
    return None


# ---------------------------------------------------------------- child processes

def run_node(script, *args, secrets=None, timeout=240):
    """Run one repository script. Its output is returned to be parsed, never printed."""
    # A short path: tsx opens a socket in TMPDIR, and a socket path has a small length limit.
    scratch = tempfile.mkdtemp(prefix="course-load-", dir="/tmp")
    env = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "TMPDIR": scratch}
    env.update(secrets or {})
    child = subprocess.Popen([os.path.join(ROOT, "node_modules", ".bin", "tsx"), script, *args],
                             cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                             stderr=subprocess.PIPE, start_new_session=True)
    try:
        out, _ = child.communicate(timeout=timeout)
    finally:
        # tsx runs the script in a child of its own. After a timeout or a cancel that child would
        # go on writing while this job says it stopped, so the whole group is ended.
        try:
            os.killpg(child.pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            pass
        child.wait()
        shutil.rmtree(scratch, ignore_errors=True)
    return child.returncode, out.decode("utf-8", "replace")


def only(pattern, text, key):
    """Exactly one match, or stop. A missing or repeated line is never read as zero."""
    hits = re.findall(pattern, text, flags=re.MULTILINE | re.ASCII)
    if len(hits) != 1:
        raise Stop(key)
    return hits[0]


N = r"(\d{1,9})"


def parse_plan(text, slug):
    bad = "import-unreadable"
    verb = only(rf'^course "{re.escape(slug)}" — (update|create)$', text, bad)
    modules = only(rf"^  modules   \+{N}  ~{N}  -{N}$", text, bad)
    lessons = only(rf"^  lessons   \+{N}  ~{N}  -{N}$", text, bad)
    kept = only(rf"^  learner progress preserved: {N}$", text, bad)
    risk = only(rf"^  learner progress AT RISK:   {N}(?:   <-- .*)?$", text, bad)
    plan = {"exists": int(verb == "update"), "kept": int(kept), "at_risk": int(risk)}
    for name, values in (("modules", modules), ("lessons", lessons)):
        for part, value in zip(("add", "update", "remove"), values):
            plan[f"{name}_{part}"] = int(value)
    return plan


def quiz_plan(slug):
    """The seeder's own dry run: it picks the file, refuses drafts and validates, with no login."""
    code, out = run_node("scripts/seed-all-quizzes.ts", f"--slug={slug}", "--dry-run")
    if code != 0:
        raise Stop("quiz-refused")
    only(rf'^Dry run: nothing written for "{re.escape(slug)}" ', out, "quiz-unreadable")
    files = re.findall(r"^\S.*?/data/seed/([A-Za-z0-9._-]+\.json) \[catalogue[,\]]", out,
                       flags=re.MULTILINE)
    heads = re.findall(r"^\S.* \[(?:catalogue|draft)[,\]]", out, flags=re.MULTILINE)
    questions = re.findall(rf'^  quiz [0-9a-fA-F-]+ ".*": {N} question\(s\), pass ', out,
                           flags=re.MULTILINE)
    quizzes = re.findall(r"^  quiz ", out, flags=re.MULTILINE)
    if not files or len(files) != len(heads) or not quizzes or len(questions) != len(quizzes):
        raise Stop("quiz-unreadable")
    return {"files": files, "quizzes": len(quizzes), "questions": sum(map(int, questions))}


def signoff_note(files):
    """True when a quiz file not marked approved has wording that says sign-off is to come."""
    for name in files:
        notes = {k: v for k, v in read_json(f"data/seed/{name}").items() if k != "quizzes"}
        if str(notes.get("status", "")).strip().lower() == "approved":
            continue
        if re.search(r"pending|draft|awaiting|not (?:yet )?(?:signed|approved)",
                     json.dumps(notes), flags=re.IGNORECASE):
            return True
    return False


# ---------------------------------------------------------------- the live database (read only here)

def login():
    try:
        url = dburl.normalise(os.environ.get("DATABASE_URL", ""))
    except dburl.BadUrl:
        raise Stop("no-login") from None
    try:
        with open(temp("carsi-db-ca.b64"), encoding="ascii") as f:
            ca = f.read().strip()
    except OSError:
        raise Stop("ca-failed") from None
    return url, {"DATABASE_URL": url, "DATABASE_CA_CERT": ca}


COUNTS_SQL = """
SELECT (SELECT count(*) FROM lms_courses c WHERE c.slug = %(slug)s),
       (SELECT count(*) FROM lms_enrollments e JOIN lms_courses c ON c.id = e.course_id
         WHERE c.slug = %(slug)s),
       (SELECT count(*) FROM lms_lesson_progress p
          JOIN lms_lessons l ON l.id = p.lesson_id
          JOIN lms_modules m ON m.id = l.module_id
          JOIN lms_courses c ON c.id = m.course_id WHERE c.slug = %(slug)s),
       (SELECT count(*) FROM lms_quiz_attempts a JOIN lms_quizzes q ON q.id = a.quiz_id
          JOIN lms_courses c ON c.id = q.course_id WHERE c.slug = %(slug)s)
"""
FACTS_SQL = """SELECT title, status, is_published, price_aud, is_free
                 FROM lms_courses WHERE slug = %(slug)s"""
LESSONS_SQL = """
SELECT l.id::text, l.title, md5(coalesce(l.content_body, ''))
  FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id
  JOIN lms_courses c ON c.id = m.course_id WHERE c.slug = %(slug)s
"""


def read_live(url, slug):
    """Counts and course facts only: no learner column is ever selected."""
    try:
        import psycopg
        with dburl.connect(psycopg, url) as conn:
            conn.read_only = True
            with conn.cursor() as cur:
                cur.execute("SET LOCAL statement_timeout = '60s'")
                args = {"slug": slug}
                exists, enrolments, progress, attempts = cur.execute(COUNTS_SQL, args).fetchone()
                facts = cur.execute(FACTS_SQL, args).fetchone()
                lessons = cur.execute(LESSONS_SQL, args).fetchall()
            conn.rollback()
    except Exception:
        raise Stop("count-failed") from None
    return {"exists": int(exists), "enrolments": int(enrolments), "progress": int(progress),
            "attempts": int(attempts), "facts": facts,
            "lessons": {i: (title, digest) for i, title, digest in lessons}}


def lessons_that_differ(course, live):
    changed = 0
    for lesson in (x for m in course["modules"] for x in m["lessons"]):
        digest = hashlib.md5((lesson.get("contentBody") or "").encode()).hexdigest()
        now = live["lessons"].get(lesson["id"])
        changed += now is not None and now != (lesson["title"], digest)
    return changed


def look(course, url, secrets):
    """What loading this course would do now. Nothing is written."""
    slug = course["slug"]
    quiz = quiz_plan(slug)
    live = read_live(url, slug)
    code, out = run_node("scripts/import-course-safe.ts", f"--slug={slug}", secrets=secrets)
    if code != 0:
        raise Stop("import-refused")
    plan = parse_plan(out, slug)
    if plan["exists"] != live["exists"] or plan["kept"] + plan["at_risk"] != live["progress"]:
        raise Stop("counts-moved")
    numbers = {**plan, "enrolments": live["enrolments"], "progress": live["progress"],
               "lessons_differ": lessons_that_differ(course, live),
               "quizzes": quiz["quizzes"], "questions": quiz["questions"]}
    return numbers, live, quiz


# ---------------------------------------------------------------- steps

def step_plan():
    course = allowed_course()
    lessons = sum(len(m["lessons"]) for m in course["modules"])
    summary([f"Course: {md(course['title'])}", f"Slug: {course['slug']}",
             f"In the repository: {len(course['modules'])} modules, {lessons} lessons"])


def step_quiz_check():
    quiz = quiz_plan(allowed_course()["slug"])
    print(f"Quiz file accepted: {quiz['quizzes']} quizzes, {quiz['questions']} questions.")


def git(*args):
    done = subprocess.run(["git", "-C", ROOT, *args], stdin=subprocess.DEVNULL,
                          capture_output=True, timeout=180)
    if done.returncode != 0:
        raise Stop("git-failed")
    return done.stdout


def seed_blobs(commit):
    """{path: blob id} for data/seed/*.json and the loading scripts at one commit."""
    out = {}
    for row in git("ls-tree", "-r", "-z", commit, "--", "data/seed", *LOADER_FILES).split(b"\0"):
        if row:
            meta, path = row.split(b"\t", 1)
            out[path.decode()] = meta.split()[2].decode()
    return out


def course_parts(commit, slug):
    def show(rel):
        return json.loads(git("show", f"{commit}:{rel}"))
    catalog = show(CATALOG)
    hits = [c for c in catalog["courses"] if c.get("slug") == slug]
    ids = {c.get("instructorId") for c in hits}
    people = [i for i in catalog.get("instructors") or [] if i.get("id") in ids]
    return hits, people, cec_entry(show(APPROVALS), slug)


def step_load_check():
    slug = allowed_course()["slug"]
    approved_numbers()
    git("fetch", "--quiet", "--no-tags", "--depth=1", "origin", "main")
    here = git("rev-parse", "HEAD").decode().strip()
    main = git("rev-parse", "FETCH_HEAD").decode().strip()
    if here != os.environ.get("GITHUB_SHA"):
        raise Stop("git-failed")
    if here != main:
        if course_parts(here, slug) != course_parts(main, slug):
            raise Stop("main-changed")
        mine, theirs = seed_blobs(here), seed_blobs(main)
        for path in sorted(set(mine) | set(theirs)):
            if mine.get(path) == theirs.get(path) or path in (CATALOG, APPROVALS):
                continue
            if path in LOADER_FILES:
                raise Stop("main-changed")
            if not path.endswith(".json"):
                continue
            for commit, blobs in ((here, mine), (main, theirs)):
                if path in blobs:
                    data = json.loads(git("show", f"{commit}:{path}"))
                    if isinstance(data, dict) and data.get("courseSlug") == slug:
                        raise Stop("main-changed")
    print("main still has the course, quiz and loading scripts that were previewed.")


def step_ca():
    allowed_course()
    token = os.environ.get("DIGITALOCEAN_TOKEN", "")
    if not token:
        raise Stop("no-token")
    try:
        cid = do_firewall.cluster_id(token, os.environ.get("DB_CLUSTER_NAME", "carsi-db"))
        value = do_firewall._call("GET", f"/databases/{cid}/ca", token)["ca"]["certificate"]
        pem = base64.b64decode(value, validate=True)
    except Exception:
        raise Stop("ca-failed") from None
    if not pem.lstrip().startswith(b"-----BEGIN CERTIFICATE-----") or b"PRIVATE" in pem:
        raise Stop("ca-failed")
    with open(temp("carsi-db-ca.b64"), "w", encoding="ascii") as f:
        f.write(value)
    print("Saved the database's public CA certificate for the next step.")


def money(value):
    return f"${Decimal(value).quantize(Decimal('0.01'), ROUND_HALF_UP)}"


def same(yes):
    return "same as the repository" if yes else "DIFFERENT from the repository, will be replaced"


def preview_lines(course, n, live, quiz):
    free = course.get("isFree") is True
    lines = [
        f"### Preview: {md(course['title'])}", "",
        f"- Course slug: {course['slug']}",
        f"- Price that will be live: {'Free' if free else money(price_of(course)) + ' AUD'}",
        f"- Live now: {'yes, this updates it' if n['exists'] else 'no, this creates it'}",
    ]
    if live["facts"]:
        title, status, published, price, is_free = live["facts"]
        price_same = Decimal(price) == price_of(course) and bool(is_free) == free
        is_live = str(status).strip().lower() == "published"
        lines += [f"- Live title: {same(title == course['title'])}",
                  f"- Live price: {money(price)}{' (free)' if is_free else ''}, {same(price_same)}",
                  f"- Live now to the public: {'yes' if is_live else 'no, this publishes it'}"]
    lines += [
        f"- Modules: {n['modules_add']} to add, {n['modules_update']} to update, "
        f"{n['modules_remove']} to remove",
        f"- Lessons: {n['lessons_add']} to add, {n['lessons_update']} to update "
        f"({n['lessons_differ']} with a different title or text), {n['lessons_remove']} to remove",
        f"- Quiz: {n['quizzes']} quizzes, {n['questions']} questions",
        f"- Enrolments: {n['enrolments']}",
        f"- Learner progress rows kept: {n['kept']}",
        f"- Learner progress rows AT RISK: {n['at_risk']}",
        f"- Quiz attempts on record: {live['attempts']}",
        "- Loading replaces the live title, price, description and lesson text with the "
        "repository copy.",
    ]
    if signoff_note(quiz["files"]):
        lines.append("- **CHECK FIRST: the quiz file carries a note that sign-off is pending. "
                     "Approve the load only if the quiz has been signed off.**")
    return lines


def step_preview():
    course = allowed_course()
    url, secrets = login()
    numbers, live, quiz = look(course, url, secrets)
    summary(preview_lines(course, numbers, live, quiz))
    if numbers["at_risk"]:
        raise Stop("at-risk")
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
        for name in NUMBERS:
            f.write(f"{name}={int(numbers[name])}\n")
    print("Nothing was written. Approve the next job to load the course.")


def approved_numbers():
    out = {}
    for name in NUMBERS:
        value = os.environ.get(f"PREVIEW_{name.upper()}", "")
        if not re.fullmatch(r"[0-9]{1,9}", value, flags=re.ASCII):
            raise Stop("bad-number")
        out[name] = int(value)
    return out


def step_load():
    course = allowed_course()
    slug = course["slug"]
    approved = approved_numbers()
    url, secrets = login()
    numbers, before, quiz = look(course, url, secrets)
    if numbers["at_risk"]:
        raise Stop("at-risk")
    if any(numbers[name] != approved[name] for name in NUMBERS):
        raise Stop("differs")

    set_state("course-started")
    code, out = run_node("scripts/import-course-safe.ts", f"--slug={slug}", "--apply",
                         secrets=secrets)
    if code != 0:
        raise Stop("import-failed")
    only(r"^done\. curriculum now matches the catalogue; \d+ progress row\(s\) present\.$", out,
         "import-failed")
    set_state("course-loaded")

    problems = []
    try:
        code, out = run_node("scripts/seed-all-quizzes.ts", f"--slug={slug}", secrets=secrets)
        written = only(rf'^✓ Seeded {N} quiz\(zes\) for "{re.escape(slug)}"\.$', out,
                       "quiz-failed")
        if code != 0 or int(written) != quiz["quizzes"]:
            raise Stop("quiz-failed")
        set_state("all-loaded")
    except (Stop, subprocess.TimeoutExpired):
        problems.append("quiz-failed")

    # Asked even when the quiz step failed: learner rows matter more than either step.
    after = read_live_or_none(url, slug)
    names = ("enrolments", "progress", "attempts")
    if after is None:
        problems.append("count-failed")
    else:
        for name in names:
            print(f"{name}: {before[name]} before, {after[name]} after")
        if any(after[name] < before[name] for name in names):
            problems.append("rows-fell")
    for key in problems[1:]:
        print(f"::error::{REASONS[key]}")
    if problems:
        raise Stop(problems[0])


def read_live_or_none(url, slug):
    try:
        return read_live(url, slug)
    except Stop:
        return None


def step_state():
    path = temp("course-load-state")
    value = "none"
    if os.path.exists(path):
        with open(path, encoding="utf-8") as f:
            value = f.read()
    # An unreadable marker means a write may have started, so it is never reported as "nothing".
    summary([f"**Result: {STATES.get(value, STATES['course-started'])}**"])


# ---------------------------------------------------------------- the public page

class Page(HTMLParser):
    """Text of each h1, h2, p and span, plus every JSON-LD block. Comments are ignored."""

    KEEP = ("h1", "h2", "p", "span")

    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.texts, self.ld, self._open = [], [], []
        self._script, self._hidden = None, False  # _script: a JSON-LD block being read
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self._hidden = True
            if dict(attrs).get("type") == "application/ld+json":
                self._script = []
        elif tag in self.KEEP:
            entry = [tag, []]
            self._open.append(entry)
            self.texts.append(entry)

    def handle_endtag(self, tag):
        if tag == "script":
            if self._script is not None:
                try:
                    self.ld.append(json.loads("".join(self._script)))
                except ValueError:
                    pass
            self._script = None
        if tag in ("script", "style"):
            self._hidden = False
        for i in range(len(self._open) - 1, -1, -1):
            if self._open[i][0] == tag:
                del self._open[i:]
                break

    def handle_data(self, data):
        if self._script is not None:
            self._script.append(data)
        elif not self._hidden:
            for entry in self._open:
                entry[1].append(data)

    def all(self, tag):
        return [squash("".join(t)) for name, t in self.texts if name == tag]

    def after_heading(self, heading):
        """The first paragraph after an h2 with exactly this text."""
        seen = False
        for name, parts in self.texts:
            text = squash("".join(parts))
            if name == "h2":
                seen = text == heading
            elif seen and name == "p":
                return text
        return None


def squash(text):
    return re.sub(r"\s+", " ", text).strip()


def offers(node):
    if isinstance(node, list):
        for item in node:
            yield from offers(item)
    elif isinstance(node, dict):
        if node.get("@type") == "Offer":
            yield node
        for value in node.values():
            yield from offers(value)


def plural(n, word):
    return f"{n} {word}{'' if n == 1 else 's'}"


def page_problems(html, course, approved):
    """Names of the facts the page does not show. Fixed words only, so safe to print."""
    page = Page(html)
    price = price_of(course)
    free = course.get("isFree") is True or price == 0
    label = "Free" if free else f"${price.quantize(Decimal(1), ROUND_HALF_UP)}AUD"
    lessons = sum(len(m["lessons"]) for m in course["modules"])
    counts = f"{plural(len(course['modules']), 'module')} · {plural(lessons, 'lesson')}"
    shown = page.after_heading("How the course is built") or ""
    want, other = (CEC_SENTENCE, CARSI_SENTENCE) if approved else (CARSI_SENTENCE, CEC_SENTENCE)
    spans = page.all("span")
    bad = []
    if page.all("h1") != [squash(course["title"])]:
        bad.append("title")
    if label not in page.all("p"):
        bad.append("price")
    for offer in offers(page.ld):
        if str(offer.get("url", "")).endswith(f"/courses/{course['slug']}/enrol"):
            try:
                exact = Decimal(str(offer.get("price")))
            except InvalidOperation:
                exact = None
            if exact != price.quantize(Decimal("0.01"), ROUND_HALF_UP):
                bad.append("exact price in the page data")
                break
    if shown != counts and not shown.startswith(counts + " · "):
        bad.append("module and lesson count")
    if want not in spans or other in spans:
        bad.append("credential sentence")
    return bad


def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": "carsi-course-load-check"})
    try:
        with urllib.request.urlopen(request, timeout=30) as r:
            if r.status != 200 or r.geturl().split("?")[0] != url:
                return None
            return r.read().decode("utf-8", "replace")
    except (urllib.error.URLError, OSError):
        return None


def step_check(tries=21, wait=30):
    course = allowed_course()
    entry = cec_entry(read_json(APPROVALS), course["slug"])
    approved = bool(entry) and entry.get("status") == "approved"  # isCecApprovedCourse
    url = f"{SITE}/courses/{course['slug']}"
    bad = []
    for n in range(1, tries + 1):
        html = fetch(url)
        bad = ["page did not open"] if html is None else page_problems(html, course, approved)
        if not bad:
            summary([f"**Live page checked:** {url} shows the right title, price, module and "
                     "lesson count and credential sentence."])
            return
        print(f"Check {n} of {tries}: not right yet ({', '.join(bad)}).")
        if n < tries:
            time.sleep(wait)
    summary([f"**The load finished, but the live page is not right:** {', '.join(bad)}."])
    raise Stop("page-wrong")


STEPS = {"plan": step_plan, "quiz-check": step_quiz_check, "load-check": step_load_check,
         "ca": step_ca, "preview": step_preview, "load": step_load, "state": step_state,
         "check": step_check}


def main(argv):
    try:
        step = STEPS.get(argv[1]) if len(argv) == 2 else None
        if step is None:
            raise Stop("usage")
        step()
        return 0
    except Stop as e:
        print(f"::error::{REASONS[e.key]}")
    except BaseException as e:  # cancel included. The type name only: a message can hold a login.
        print(f"::error::Stopped by an unexpected {type(e).__name__}. No details are shown "
              "because this log is public.")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
