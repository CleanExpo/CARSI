"""Tests for course_load.py and course-load.yml: python3 db/ops/test_course_load.py

No network and no database. Each test builds a throwaway repository holding the real db/ops
scripts, a small catalogue, a stand-in for tsx and a stand-in for psycopg, then runs
course_load.py as a separate process, exactly as the workflow does. The stand-ins shout a made-up
login and a made-up learner in every message, so any test also fails if either reaches the output.
The real importer, seeder and Postgres are exercised by test_course_load_db.py.
"""
import base64
import copy
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from unittest import mock

sys.dont_write_bytecode = True
HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent.parent
sys.path.insert(0, str(HERE))
import course_load as cl  # noqa: E402

SLUG = "drying-basics"
ALL_STEPS = ("plan", "quiz-check", "load-check", "ca", "preview", "load", "check")
# Assembled at run time: not a real login, and never written as one in this file.
PASSWORD = "-".join(["made", "up", "word", "889"])
HOST = ".".join(["db-fixture", "invalid"])
LOGIN = "postgresql" + "://fixture_user:" + PASSWORD + "@" + HOST + ":25060/fixturedb?sslmode=require"
LEARNER = "casey.learner" + "@" + "example.invalid"
SECRETS = (PASSWORD, HOST, "fixture_user", "fixturedb", LEARNER, "fixture-token", "fixture-gh")
NOISE = f"PrismaClientInitializationError: {LOGIN} user {LEARNER} answered B"

COURSE = {
    "id": "c1", "slug": SLUG, "title": "Drying <Basics> & More", "status": "published",
    "isPublished": True, "priceAud": 148.5, "isFree": False, "instructorId": "i1",
    "category": "Water", "modules": [
        {"id": "m1", "title": "One", "lessons": [
            {"id": "l1", "title": "First", "contentBody": "alpha"},
            {"id": "l2", "title": "Second", "contentBody": "beta"}]}],
}
QUIZ = {"courseSlug": SLUG, "status": "approved", "note": "from the v1-draft folder", "quizzes": []}


def digest(text):
    return hashlib.md5(text.encode()).hexdigest()


LIVE = {"counts": [1, 4, 9, 3], "facts": ["Old title", "published", True, "99.00", False],
        "lessons": [["l1", "First", digest("alpha")], ["l2", "Second", digest("older")]]}


def plan_text(kept=9, risk=0, lessons="+0  ~2  -0"):
    tail = "   <-- these rows die with their removed lessons" if risk else ""
    return (f'\ncourse "{SLUG}" — update\n  modules   +0  ~1  -0\n  lessons   {lessons}\n'
            f"  learner progress preserved: {kept}\n  learner progress AT RISK:   {risk}{tail}\n"
            "\nDRY RUN — nothing written. Add --apply.\n")


QUIZ_DRY = (f"/x/data/seed/{SLUG}-quiz.json [catalogue, status: approved]\n"
            '  quiz aaaaaaaa-0000 "One": 5 question(s), pass 80%, 3 attempt(s)\n'
            '  quiz bbbbbbbb-0000 "Two": 7 question(s), pass 80%, 3 attempt(s)\n'
            f'Dry run: nothing written for "{SLUG}" (course existence not checked).\n')
GOOD = {
    "import-dry": [0, plan_text()],
    "import-apply": [0, plan_text() + "\napplying (one transaction)...\n"
                     "done. curriculum now matches the catalogue; 9 progress row(s) present.\n"],
    "quiz-dry": [0, QUIZ_DRY],
    "quiz-apply": [0, f'✓ Seeded 2 quiz(zes) for "{SLUG}".\n'],
    "db": [LIVE],
}
NUMBERS = {"exists": 1, "enrolments": 4, "progress": 9, "modules_add": 0, "modules_update": 1,
           "modules_remove": 0, "lessons_add": 0, "lessons_update": 2, "lessons_remove": 0,
           "lessons_differ": 1, "quizzes": 2, "questions": 12}

FAKE_TSX = '''#!%s
import json, os, sys
kind = "import" if "import-course" in sys.argv[1] else "quiz"
if kind == "import":
    mode = "apply" if "--apply" in sys.argv else "dry"
else:
    mode = "dry" if "--dry-run" in sys.argv else "apply"
with open("calls.jsonl", "a") as f:
    f.write(json.dumps([kind + "-" + mode, sys.argv[1:], dict(os.environ)]) + "\\n")
code, out = json.load(open("scenario.json"))[kind + "-" + mode]
noise = json.load(open("noise.json"))
sys.stdout.buffer.write((out + noise + "\\n").encode())
sys.stderr.write(noise)
sys.exit(code)
''' % sys.executable

FAKE_PSYCOPG = '''
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
class OperationalError(Exception): pass
class Cur:
    def __init__(self, live): self.live, self.rows = live, []
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def execute(self, sql, args=None):
        assert not any(w in sql.upper() for w in ("INSERT", "UPDATE", "DELETE", "EMAIL"))
        if "count(*)" in sql: self.rows = [self.live["counts"]]
        elif "is_published" in sql: self.rows = [self.live["facts"]]
        else: self.rows = self.live["lessons"]
        return self
    def fetchone(self): return self.rows[0]
    def fetchall(self): return self.rows
class Conn:
    def __init__(self, live): self.live = live
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def cursor(self): return Cur(self.live)
    def rollback(self): pass
def connect(url, **kw):
    path = os.path.join(ROOT, "db-reads")
    n = len(open(path).read()) if os.path.exists(path) else 0
    with open(path, "a") as f: f.write("x")
    states = json.load(open(os.path.join(ROOT, "scenario.json")))["db"]
    live = states[min(n, len(states) - 1)]
    if live == "raise":
        raise ValueError("connection to " + url + " failed")
    return Conn(live)
'''


class Case(unittest.TestCase):
    def setUp(self):
        self.root = pathlib.Path(tempfile.mkdtemp(prefix="course-load-"))
        self.addCleanup(shutil.rmtree, self.root, True)
        (self.root / "db/ops").mkdir(parents=True)
        for name in ("course_load.py", "dburl.py", "do_firewall.py"):
            shutil.copy(HERE / name, self.root / "db/ops")
        (self.root / "db/ops/psycopg.py").write_text(FAKE_PSYCOPG)
        (self.root / "node_modules/.bin").mkdir(parents=True)
        tsx = self.root / "node_modules/.bin/tsx"
        tsx.write_text(FAKE_TSX)
        tsx.chmod(0o755)
        for rel in cl.LOADER_FILES:
            (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
            (self.root / rel).write_text("// loader\n")
        self.temp = self.root / "runner-temp"
        self.temp.mkdir()
        (self.temp / "carsi-db-ca.b64").write_text("Q0E=")
        (self.root / "noise.json").write_text(json.dumps(NOISE))
        self.write([COURSE])
        self.scenario()

    def write(self, courses, quiz=QUIZ, approvals=(), other=None):
        seed = self.root / "data/seed"
        seed.mkdir(parents=True, exist_ok=True)
        (seed / "courses-catalog.json").write_text(json.dumps(
            {"courses": courses, "instructors": [{"id": "i1", "fullName": "A"}, {"id": "i2"}]}))
        (seed / "cec-approvals.json").write_text(json.dumps({"approvals": list(approvals)}))
        (seed / f"{SLUG}-quiz.json").write_text(json.dumps(quiz))
        (seed / "other-quiz.json").write_text(json.dumps(other or {"courseSlug": "other"}))

    def scenario(self, **changes):
        data = {**GOOD, **{k.replace("_", "-"): v for k, v in changes.items()}}
        (self.root / "scenario.json").write_text(json.dumps(data))

    def run_step(self, step, numbers=NUMBERS, **env):
        full = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "SLUG": SLUG,
                "GITHUB_REF": "refs/heads/main", "RUNNER_TEMP": str(self.temp),
                "GITHUB_OUTPUT": str(self.root / "output"), "PYTHONDONTWRITEBYTECODE": "1",
                "GITHUB_STEP_SUMMARY": str(self.root / "summary"), "DATABASE_URL": LOGIN,
                "DIGITALOCEAN_TOKEN": "fixture-token", "GITHUB_TOKEN": "fixture-gh"}
        full.update({f"PREVIEW_{k.upper()}": str(v) for k, v in numbers.items()})
        full.update(env)
        done = subprocess.run([sys.executable, "db/ops/course_load.py", step], cwd=self.root,
                              env=full, capture_output=True, text=True)
        self.log = done.stdout + done.stderr
        everything = self.log + "".join(
            p.read_text() for p in (self.root / "output", self.root / "summary",
                                    self.temp / "course-load-state") if p.exists())
        for secret in SECRETS:
            self.assertNotIn(secret, everything)
        self.assertNotIn("Traceback", everything)
        return done.returncode

    def refused(self, step, reason, **kw):
        self.assertEqual(self.run_step(step, **kw), 1, self.log)
        self.assertIn(cl.REASONS[reason], self.log)

    def calls(self):
        path = self.root / "calls.jsonl"
        return [json.loads(x) for x in path.read_text().splitlines()] if path.exists() else []

    def writes(self):
        return [c[0] for c in self.calls() if c[0].endswith("apply")]

    def state(self):
        self.assertEqual(self.run_step("state"), 0)
        return self.log


class Plan(Case):
    def test_good_course(self):
        self.assertEqual(self.run_step("plan"), 0, self.log)

    def test_bad_and_hostile_slugs(self):
        for slug in ("", "Drying-Basics", "../x", "a b", "$(id)", "a;id", f"{SLUG}\n",
                     f"{SLUG} --allow-progress-loss", "::set-output::x", "é", "x" * 201):
            for step in ("plan", "load"):
                with self.subTest(slug=slug, step=step):
                    self.refused(step, "bad-slug", SLUG=slug)
        for step in ALL_STEPS:
            self.refused(step, "bad-slug", SLUG="$(id)")
        self.refused("plan", "unknown-course", SLUG="--all")
        self.assertEqual(self.calls(), [])

    def test_unknown_and_duplicate_course(self):
        self.refused("plan", "unknown-course", SLUG="no-such-course")
        self.write([COURSE, COURSE])
        self.refused("plan", "unknown-course")

    def test_draft_course(self):
        for change in ({"status": "draft"}, {"isPublished": False}, {"isPublished": None}):
            self.write([{**COURSE, **change}])
            for step in ("plan", "preview", "load"):
                self.refused(step, "not-published")
        self.assertEqual(self.calls(), [])

    def test_rewritten_course_waits_for_the_old_credit_to_end(self):
        def entry(end, status="not_submitted"):
            return [{"slug": SLUG, "status": status, "priorPeriods": [
                {"approvedHours": 1, "approvedAt": "2024-01-18", "expiresAt": end}]}]
        for end in ("2999-01-03", "soon", "", None, "2020-1-3", "2020-02-30"):
            self.write([COURSE], approvals=entry(end))
            for step in ("plan", "quiz-check", "load-check", "ca", "preview", "load", "check"):
                with self.subTest(end=end, step=step):
                    self.refused(step, "old-credit")
        self.assertEqual(self.calls(), [])
        for odd in ({}, "soon", [], [None], ["2020-01-03"]):
            held = [{"slug": SLUG, "status": "not_submitted", "priorPeriods": odd}]
            self.assertTrue(cl.old_credit_holds({"approvals": held}, SLUG), odd)
        for start in ("2998-01-01", "", None, "2020-1-3"):  # an approval that has not started
            future = [{**entry("2999-01-03", "approved")[0], "approvedAt": start}]
            self.assertTrue(cl.old_credit_holds({"approvals": future}, SLUG), start)
        twice = [{"slug": SLUG, "status": "not_submitted"}, *entry("2999-01-03")]
        for order in (twice, twice[::-1]):  # listed twice: held whichever comes first
            self.assertTrue(cl.old_credit_holds({"approvals": order}, SLUG))
        started = [{**entry("2999-01-03", "approved")[0], "approvedAt": "2020-01-03"}]
        for approvals in (entry("2020-01-03"), started, []):
            self.write([COURSE], approvals=approvals)
            self.assertEqual(self.run_step("plan"), 0, self.log)

    def test_old_credit_ends_at_midnight_utc_like_the_site(self):
        utc = cl.timezone.utc
        real = json.loads((REPO / cl.APPROVALS).read_text())
        for name in ("porous-materials-drying", "mould-identification-and-remediation",
                     "drying-techniques-and-equipment", "psychrometry-and-the-drying-process"):
            slug = f"introduction-to-{name}"
            self.assertTrue(cl.old_credit_holds(
                real, slug, cl.datetime(2027, 1, 2, 23, 59, 59, tzinfo=utc)), slug)
            self.assertFalse(cl.old_credit_holds(
                real, slug, cl.datetime(2027, 1, 3, tzinfo=utc)), slug)
        self.assertFalse(cl.old_credit_holds(real, "no-such-course"))

    def test_wrong_branch(self):
        for step in ALL_STEPS:
            self.refused(step, "not-main", GITHUB_REF="refs/heads/feature")
        self.refused("plan", "not-main", GITHUB_REF="refs/tags/main")
        self.assertEqual(self.calls(), [])

    def test_course_with_no_modules_or_no_public_page(self):
        self.write([{**COURSE, "modules": []}])
        self.refused("plan", "no-modules")
        for change in ({"category": cl.ONBOARDING_BRAND}, {"meta": {"brand": cl.ONBOARDING_BRAND}}):
            self.write([{**COURSE, **change}])
            self.refused("plan", "no-public-page")
        self.write([{**COURSE, "priceAud": "NaN"}])
        self.refused("plan", "bad-price")


class Preview(Case):
    def test_reads_only_and_hands_over_digits(self):
        self.assertEqual(self.run_step("preview"), 0, self.log)
        out = dict(x.split("=") for x in (self.root / "output").read_text().splitlines())
        self.assertEqual({k: int(v) for k, v in out.items()}, NUMBERS)
        self.assertEqual(self.writes(), [])
        text = (self.root / "summary").read_text()
        for want in ("Enrolments: 4", "rows kept: 9", "AT RISK: 0", "$148.50 AUD", "$99.00",
                     "Live title: DIFFERENT", "2 to update (1 with", "Quiz attempts on record: 3",
                     r"Drying \<Basics\> \& More"):
            self.assertIn(want, text)
        self.assertNotIn("CHECK FIRST", text)

    def test_children_get_exactly_the_named_environment(self):
        self.run_step("preview")
        # The two extras are set by macOS and Python themselves, not passed on.
        by = {c[0]: set(c[2]) - {"__CF_USER_TEXT_ENCODING", "LC_CTYPE"} for c in self.calls()}
        self.assertEqual(by["quiz-dry"], {"PATH", "HOME", "TMPDIR"})
        self.assertEqual(by["import-dry"],
                         {"PATH", "HOME", "TMPDIR", "DATABASE_URL", "DATABASE_CA_CERT"})

    def test_children_get_a_short_private_temp_folder(self):
        """tsx opens a socket there, and a long path makes a good quiz look refused."""
        self.run_step("quiz-check")
        folder = self.calls()[0][2]["TMPDIR"]
        self.assertLess(len(folder), 40)
        self.assertNotIn(str(self.temp), folder)
        self.assertFalse(os.path.exists(folder), "removed when the script ends")

    def test_progress_at_risk_is_shown_and_never_offered(self):
        self.scenario(import_dry=[0, plan_text(kept=7, risk=2, lessons="+0  ~1  -1")])
        self.refused("preview", "at-risk")
        self.assertIn("AT RISK: 2", (self.root / "summary").read_text())
        self.assertFalse((self.root / "output").exists())

    def test_unreadable_plan_is_never_zero(self):
        good = plan_text()
        for bad in ("", good.replace("AT RISK:   0", "AT RISK:   none"), good + good,
                    good.replace("  learner progress AT RISK:   0\n", ""),
                    good.replace(SLUG, "another-course"), good.replace("+0  ~2", "+x  ~2")):
            self.scenario(import_dry=[0, bad])
            self.refused("preview", "import-unreadable")

    def test_plan_must_agree_with_the_count(self):
        self.scenario(import_dry=[0, plan_text(kept=8)])
        self.refused("preview", "counts-moved")

    def test_import_refusal(self):
        self.scenario(import_dry=[1, plan_text()])
        self.refused("preview", "import-refused")

    def test_no_approved_quiz_stops_before_any_connection(self):
        self.scenario(quiz_dry=[1, NOISE])
        self.refused("preview", "quiz-refused")
        self.refused("quiz-check", "quiz-refused")
        self.scenario(quiz_dry=[0, QUIZ_DRY.replace("[catalogue", "[draft")])
        self.refused("preview", "quiz-unreadable")
        self.assertFalse((self.root / "db-reads").exists())

    def test_signoff_note_is_shown(self):
        self.write([COURSE], quiz={**QUIZ, "status": None, "note": "draft pending SME sign-off"})
        self.assertEqual(self.run_step("preview"), 0, self.log)
        self.assertIn("CHECK FIRST", (self.root / "summary").read_text())

    def test_login_hidden_when_the_connection_fails(self):
        self.scenario(db=["raise"])
        self.refused("preview", "count-failed")
        self.refused("load", "count-failed")
        self.refused("preview", "no-login", DATABASE_URL="nonsense " + PASSWORD)

    def test_login_hidden_when_something_unexpected_breaks(self):
        (self.root / "db/ops/dburl.py").write_text(
            "class BadUrl(Exception): pass\ndef normalise(raw): raise RuntimeError(raw)\n")
        self.assertEqual(self.run_step("preview"), 1)
        self.assertIn("unexpected RuntimeError", self.log)


class Load(Case):
    def test_loads_course_then_quiz(self):
        self.assertEqual(self.run_step("load"), 0, self.log)
        self.assertEqual(self.writes(), ["import-apply", "quiz-apply"])
        extra = {"import-dry": [], "import-apply": ["--apply"], "quiz-dry": ["--dry-run"],
                 "quiz-apply": []}
        for name, argv, _ in self.calls():
            self.assertEqual(argv[1:], [f"--slug={SLUG}", *extra[name]])
        self.assertIn(cl.STATES["all-loaded"], self.state())

    def test_any_changed_number_stops_before_writing(self):
        for name in NUMBERS:
            with self.subTest(name=name):
                self.refused("load", "differs", numbers={**NUMBERS, name: NUMBERS[name] + 1})
        self.assertEqual(self.writes(), [])
        self.assertIn(cl.STATES["none"], self.state())

    def test_hostile_numbers(self):
        for value in ("", "-1", "1 ", "1\n", "1e3", "٣", "$(id)", "1234567890", "true", "0x1"):
            with self.subTest(value=value):
                self.refused("load", "bad-number", numbers={**NUMBERS, "progress": value})
        self.refused("load-check", "bad-number", numbers={**NUMBERS, "progress": "$(id)"})
        self.assertEqual(self.calls(), [])

    def test_progress_at_risk_since_the_preview(self):
        self.scenario(import_dry=[0, plan_text(kept=8, risk=1)])
        self.refused("load", "at-risk")
        self.assertEqual(self.writes(), [])

    def test_course_step_fails(self):
        for bad in ([1, NOISE], [0, "done. WARNING: drift remains; 9 progress row(s) present."]):
            self.scenario(import_apply=bad)
            self.refused("load", "import-failed")
            self.assertNotIn("quiz-apply", self.writes())
            self.assertIn(cl.STATES["course-started"], self.state())

    def test_quiz_step_fails_after_the_course_loaded(self):
        for bad in ([1, NOISE], [0, ""], [0, f'✓ Seeded 1 quiz(zes) for "{SLUG}".\n']):
            self.scenario(quiz_apply=bad)
            self.refused("load", "quiz-failed")
            self.assertIn("progress: 9 before, 9 after", self.log)
            self.assertIn(cl.STATES["course-loaded"], self.state())

    def test_fewer_learner_rows_afterwards_fails(self):
        for i in (1, 2, 3):
            (self.root / "db-reads").unlink(missing_ok=True)
            after = copy.deepcopy(LIVE)
            after["counts"][i] -= 1
            self.scenario(db=[LIVE, after])
            self.refused("load", "rows-fell")
        (self.root / "db-reads").unlink()
        self.scenario(db=[LIVE, "raise"])
        self.refused("load", "count-failed")

    def test_a_timed_out_script_is_really_stopped(self):
        """tsx runs the script in a child of its own, which must not go on writing."""
        late = self.root / "late"
        inner = f"import time; time.sleep(2); open({str(late)!r}, 'w').close()"
        (self.root / "node_modules/.bin/tsx").write_text(
            f"#!{sys.executable}\nimport subprocess, sys\n"
            f"open({str(self.root / 'started')!r}, 'w').close()\n"
            f"subprocess.run([sys.executable, '-c', {inner!r}])\n")
        with mock.patch.object(cl, "ROOT", str(self.root)), \
                mock.patch.dict(os.environ, {"RUNNER_TEMP": str(self.temp)}):
            with self.assertRaises(subprocess.TimeoutExpired):
                cl.run_node("x.ts", timeout=1)
        self.assertTrue((self.root / "started").exists())
        time.sleep(2)
        self.assertFalse(late.exists())

    def test_state_is_never_nothing_when_unreadable(self):
        (self.temp / "course-load-state").write_text("")
        self.assertIn(cl.STATES["course-started"], self.state())


class LoadCheck(Case):
    """A real repository with a second, bare one standing in for GitHub's main."""

    def sh(self, *args, cwd=None):
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.invalid",
                               "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null",
                               *args], cwd=cwd or self.root, check=True, capture_output=True,
                              text=True).stdout.strip()

    def setUp(self):
        super().setUp()
        (self.root / ".gitignore").write_text(
            "runner-temp\nnode_modules\n*.jsonl\nscenario.json\noutput\nsummary\n")
        self.sh("init", "-q", "-b", "main")
        self.commit("one")
        self.sha = self.sh("rev-parse", "HEAD")
        self.origin = pathlib.Path(tempfile.mkdtemp(prefix="course-load-origin-"))
        self.addCleanup(shutil.rmtree, self.origin, True)
        self.bare = self.origin / "o.git"
        self.sh("clone", "-q", "--bare", str(self.root), str(self.bare))
        self.sh("remote", "add", "origin", self.bare.as_uri())

    def commit(self, message):
        self.sh("add", "-A")
        self.sh("commit", "-qm", message)

    def main_moves(self, change):
        change()
        self.commit("two")
        self.sh("fetch", "-q", str(self.root), "+main:main", cwd=self.bare)
        self.sh("reset", "-q", "--hard", self.sha)

    def test_unchanged_and_unrelated_changes_pass(self):
        self.assertEqual(self.run_step("load-check", GITHUB_SHA=self.sha), 0, self.log)
        self.main_moves(lambda: self.write([{**COURSE, "slug": "new", "id": "c9"}, COURSE],
                                           other={"courseSlug": "other", "x": 1}))
        self.assertEqual(self.run_step("load-check", GITHUB_SHA=self.sha), 0, self.log)

    def test_changed_course_quiz_approval_or_loader_stops(self):
        approved = [{"slug": SLUG, "status": "approved"}]
        cases = {
            "course": lambda: self.write([{**COURSE, "title": "New"}]),
            "course removed": lambda: self.write([]),
            "quiz": lambda: self.write([COURSE], quiz={**QUIZ, "status": "draft"}),
            "second quiz file": lambda: self.write([COURSE], other={"courseSlug": SLUG}),
            "approval": lambda: self.write([COURSE], approvals=approved),
            "loader": lambda: (self.root / cl.LOADER_FILES[0]).write_text("// safer\n"),
        }
        for name, change in cases.items():
            with self.subTest(name):
                self.main_moves(change)
                self.refused("load-check", "main-changed", GITHUB_SHA=self.sha)

    def test_unreachable_main_or_wrong_checkout_stops(self):
        self.refused("load-check", "git-failed", GITHUB_SHA="0" * 40)
        self.sh("remote", "set-url", "origin", (self.origin / "gone.git").as_uri())
        self.refused("load-check", "git-failed", GITHUB_SHA=self.sha)


class Certificate(Case):
    def ca(self, reply):
        (self.root / "db/ops/do_firewall.py").write_text(
            "import json\nREPLY = json.loads(%r)\n"
            "def cluster_id(token, name): return 'cid'\n"
            "def _call(method, path, token):\n"
            "    if REPLY is None: raise OSError('secret ' + token)\n"
            "    assert (method, path) == ('GET', '/databases/cid/ca')\n"
            "    return REPLY\n" % json.dumps(reply))
        (self.temp / "carsi-db-ca.b64").unlink(missing_ok=True)

    def test_public_certificate_is_kept_as_sent(self):
        mark = "-----{} CERTIFICATE-----"
        pem = mark.format("BEGIN") + "\nabc\n" + mark.format("END") + "\n"
        value = base64.b64encode(pem.encode()).decode()
        self.ca({"ca": {"certificate": value}})
        self.assertEqual(self.run_step("ca"), 0, self.log)
        self.assertEqual((self.temp / "carsi-db-ca.b64").read_text(), value)
        self.assertNotIn(value, self.log)

    def test_anything_else_stops(self):
        private = base64.b64encode(("-----BEGIN PRIVATE" + " KEY-----").encode()).decode()
        for reply in (None, {}, {"ca": {"certificate": "not base64!"}},
                      {"ca": {"certificate": private}}):
            self.ca(reply)
            self.refused("ca", "ca-failed")
            self.refused("preview", "ca-failed")
        self.refused("ca", "no-token", DIGITALOCEAN_TOKEN="")


def page(title="Drying &lt;Basics&gt; &amp; More", price="$149<span>AUD</span>", exact="148.5",
         counts="1<!-- --> module<!-- --> · 2 lessons<!-- --> · 3h", sentence=cl.CARSI_SENTENCE):
    ld = ('{"@type":"Course","offers":{"@type":"Offer","price":%s,"url":"https://carsi.com.au/'
          'courses/%s/enrol"}}' % (exact, SLUG))
    return (f'<script type="application/ld+json">{ld}</script><script>var p="<p>Free</p>"</script>'
            f"<h1>{title}</h1><p><span>{sentence}</span> more</p><p>{price}</p>"
            f"<h2>Other</h2><p>9 modules</p><h2>How the course is built</h2><p>{counts}</p>")


class PageCheck(unittest.TestCase):
    def bad(self, html, course=COURSE, approved=False):
        return cl.page_problems(html, course, approved)

    def test_right_page(self):
        self.assertEqual(self.bad(page()), [])
        self.assertEqual(self.bad(page(sentence=cl.CEC_SENTENCE), approved=True), [])
        free = {**COURSE, "isFree": True, "priceAud": 0}
        self.assertEqual(self.bad(page(price="Free", exact="0"), free), [])

    def test_each_wrong_fact_is_named(self):
        for html, want in (
                (page(title="Old"), "title"),
                (page(price="$148<span>AUD</span>"), "price"),
                (page(price="Free"), "price"),
                (page(exact="99"), "exact price in the page data"),
                (page(counts="1 module · 3 lessons"), "module and lesson count"),
                (page(counts="1 module · 25 lessons"), "module and lesson count"),
                (page(counts="11 modules · 2 lessons"), "module and lesson count"),
                (page(sentence=cl.CEC_SENTENCE), "credential sentence"),
                (page(sentence=""), "credential sentence")):
            self.assertEqual(self.bad(html), [want])
        self.assertEqual(self.bad(page(), approved=True), ["credential sentence"])
        self.assertEqual(len(self.bad("")), 4)

    def test_retries_for_ten_minutes(self):
        os.environ.update(GITHUB_REF="refs/heads/main", SLUG=SLUG)
        old = cl.fetch, cl.read_json, cl.time.sleep
        self.addCleanup(lambda: (setattr(cl, "fetch", old[0]), setattr(cl, "read_json", old[1]),
                                 setattr(cl.time, "sleep", old[2])))
        # Approved but past its expiry date: the page still prints the CEC sentence.
        lapsed = [{"slug": SLUG, "status": "approved", "expiresAt": "2020-01-01"}]
        cl.read_json = lambda rel: {"courses": [COURSE], "approvals": lapsed}
        waits, replies = [], []
        cl.time.sleep = waits.append
        cl.fetch = lambda url: replies.pop(0)
        replies[:] = [None, page(), page(sentence=cl.CEC_SENTENCE)]
        cl.step_check()
        self.assertEqual(waits, [30, 30])
        replies[:] = [page()] * 21
        with self.assertRaises(cl.Stop):
            cl.step_check()
        self.assertGreaterEqual(sum(waits[2:]), 600)

    def test_rules_copied_from_the_page_still_match_it(self):
        def text(rel):
            return (REPO / rel).read_text(encoding="utf-8")
        onboarding = text("src/lib/onboarding/enterprise.ts")
        self.assertIn(f"ONBOARDING_BRAND = '{cl.ONBOARDING_BRAND}'", onboarding)
        self.assertIn(f"ONBOARDING_SLUG = '{cl.ONBOARDING_SLUG}'", onboarding)
        detail = text("src/components/lms/CoursePublicDetail.tsx")
        self.assertIn(cl.CEC_SENTENCE, detail)
        self.assertIn("{CARSI_CREDENTIAL_STATEMENT}", detail)
        self.assertIn("How the course is built</h2>", detail)
        self.assertIn(f"CARSI_CREDENTIAL_STATEMENT = '{cl.CARSI_SENTENCE}'",
                      text("src/components/seo/JsonLd.tsx"))
        self.assertIn("isCecApprovedCourse(course.slug)",
                      text("app/(public)/courses/[slug]/page.tsx"))
        self.assertIn("return getCecApproval(slug)?.status === 'approved';",
                      text("src/lib/seed/cec-approvals.ts"))
        self.assertIn("process.env.DATABASE_CA_CERT", text("src/lib/prisma.ts"))


class Workflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        def load(name):
            out = subprocess.run(
                ["node", "-e", "process.stdout.write(JSON.stringify(require('js-yaml').load("
                 "require('fs').readFileSync(process.argv[1],'utf8'))))",
                 str(REPO / ".github/workflows" / name)], cwd=REPO, check=True,
                capture_output=True, text=True).stdout
            return json.loads(out)
        cls.wf, cls.db = load("course-load.yml"), load("db-ops.yml")
        cls.jobs = cls.wf["jobs"]

    def test_started_by_hand_with_one_input(self):
        self.assertEqual(list(self.wf["on"]), ["workflow_dispatch"])
        self.assertEqual(list(self.wf["on"]["workflow_dispatch"]["inputs"]), ["slug"])

    def test_least_permission_and_shared_queue(self):
        self.assertEqual(self.wf["permissions"], {"contents": "read"})
        self.assertFalse([j for j in self.jobs.values() if "permissions" in j])
        self.assertEqual(self.wf["concurrency"], {
            "group": self.db["concurrency"]["group"], "cancel-in-progress": False, "queue": "max"})

    def test_order_and_approvals(self):
        self.assertEqual({k: v.get("needs") for k, v in self.jobs.items()},
                         {"plan": None, "preview": "plan", "load": "preview", "check": "load"})
        self.assertEqual({k: v.get("environment") for k, v in self.jobs.items()},
                         {"plan": None, "preview": "production-db", "load": "production-db",
                          "check": None})
        for job in self.jobs.values():
            self.assertFalse({"if", "continue-on-error", "uses"} & set(job))
            for step in job["steps"]:
                self.assertNotIn("continue-on-error", step)
                self.assertIn(step.get("if"), (None, "always()"))

    def test_pinned_actions_and_no_expression_in_a_shell_line(self):
        for job in self.jobs.values():
            for step in job["steps"]:
                self.assertNotIn("${{", step.get("run", ""))
                if "uses" in step:
                    self.assertRegex(step["uses"], r"^actions/[a-z-]+@[0-9a-f]{40}$")
                    if "checkout" in step["uses"]:
                        self.assertEqual(step["with"], {"ref": "${{ github.sha }}",
                                                        "persist-credentials": False})

    def test_each_secret_only_where_it_is_used(self):
        self.assertNotIn("secrets", json.dumps(self.wf.get("env", {})))
        seen = []
        for name, job in self.jobs.items():
            rest = {k: v for k, v in job.items() if k != "steps"}
            self.assertNotIn("secrets.", json.dumps(rest))
            for step in job["steps"]:
                for secret in re.findall(r"secrets\.(\w+)", json.dumps(step)):
                    seen.append((name, step["run"].split("ops/")[1], secret))
        token, url = "DIGITALOCEAN_TOKEN", "DATABASE_URL"
        want = [(job, script, key) for job in ("preview", "load") for script, key in (
            ("course_load.py ca", token), ("do_firewall.py open", token),
            (f"course_load.py {job}", url), ("do_firewall.py close", token))]
        self.assertEqual(seen, want)

    def test_installs_then_checks_then_firewall_and_always_closes(self):
        tool, wall = "python3 db/ops/course_load.py ", "python3 db/ops/do_firewall.py "
        middle = [tool + "quiz-check", tool + "ca", wall + "open"]
        want = {"preview": [*middle, tool + "preview", wall + "close"],
                "load": [tool + "load-check", *middle, tool + "load", wall + "close",
                         tool + "state"]}
        for job, commands in want.items():
            steps = [s for s in self.jobs[job]["steps"] if "run" in s]
            install = steps[0]["run"]
            self.assertIn("npm ci --ignore-scripts", install)
            self.assertIn("node_modules/.bin/prisma generate", install)
            self.assertNotIn("npx", install)
            self.assertEqual([s["run"] for s in steps[1:]], commands)
            always = [s["run"] for s in steps if s.get("if") == "always()"]
            self.assertEqual(always, [c for c in commands if c.endswith(("close", "state"))])
            node = next(s for s in self.jobs[job]["steps"] if "setup-node" in s.get("uses", ""))
            self.assertEqual(node["with"]["node-version"], "22")

    def test_every_number_is_handed_over(self):
        self.assertEqual(self.jobs["preview"]["outputs"], {
            n: "${{ steps.preview.outputs.%s }}" % n for n in cl.NUMBERS})
        self.assertEqual(self.jobs["load"]["env"], {"SLUG": "${{ inputs.slug }}", **{
            f"PREVIEW_{n.upper()}": "${{ needs.preview.outputs.%s }}" % n for n in cl.NUMBERS}})

    def test_no_consent_flag_anywhere(self):
        for path in (".github/workflows/course-load.yml", "db/ops/course_load.py"):
            self.assertNotRegex((REPO / path).read_text(encoding="utf-8"), r"--(allow|legacy|all)\b")


if __name__ == "__main__":
    unittest.main()
