"""The course load against a real, throwaway Postgres: python3 db/ops/test_course_load_db.py

Runs course_load.py preview and load as the workflow does, with the real importer, the real quiz
seeder and the real schema, for made-up learners. It proves that lesson progress, enrolments and
quiz attempts are byte-for-byte the same afterwards, and that every refusal writes nothing.

It ALWAYS starts its own server, on this machine, in a temporary folder that is deleted afterwards.
It never reads DATABASE_URL, so it cannot reach any other database. The server uses TLS with a
certificate from a made-up CA, like the live one, so the DATABASE_CA_CERT path is exercised too.

Needs initdb and pg_ctl (Homebrew, or /usr/lib/postgresql on Linux), openssl, and node_modules.
There is no skip: anything missing is a failure.
"""
import base64
import glob
import json
import os
import pathlib
import shutil
import socket
import subprocess
import sys
import tempfile

sys.dont_write_bytecode = True
HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent.parent

try:
    import psycopg
except ImportError:
    # Same pinned driver as the workflow, in a temporary environment, then start again inside it.
    if os.environ.get("COURSE_LOAD_VENV"):
        raise
    folder = tempfile.mkdtemp(prefix="course-load-venv-")
    try:
        python = next(p for p in (shutil.which(f"python3.{v}") for v in (12, 11, 13)) if p)
        subprocess.run([python, "-m", "venv", folder], check=True)
        inside = os.path.join(folder, "bin", "python3")
        subprocess.run([inside, "-m", "pip", "install", "--quiet", "--disable-pip-version-check",
                        "psycopg[binary]==3.2.3"], check=True)
        sys.exit(subprocess.run([inside, __file__],
                                env={**os.environ, "COURSE_LOAD_VENV": "1"}).returncode)
    finally:
        shutil.rmtree(folder, ignore_errors=True)

sys.path.insert(0, str(HERE))
import course_load as cl  # noqa: E402

PASSWORD = "-".join(["made", "up", "word", "889"])
LEARNERS = [("11111111-1111-4111-8111-111111111111", "casey.one", "Casey Madeup"),
            ("22222222-2222-4222-8222-222222222222", "robin.two", "Robin Madeup")]
SNAPSHOTS = {
    "progress": "SELECT * FROM lms_lesson_progress ORDER BY id",
    "enrolments": "SELECT * FROM lms_enrollments ORDER BY id",
    "attempts": "SELECT * FROM lms_quiz_attempts ORDER BY id",
    "learners": "SELECT * FROM lms_users ORDER BY id",
}
CONTENT = {
    "courses": "SELECT * FROM lms_courses ORDER BY id",
    "modules": "SELECT * FROM lms_modules ORDER BY id",
    "lessons": "SELECT * FROM lms_lessons ORDER BY id",
    "quizzes": "SELECT * FROM lms_quizzes ORDER BY id",
    "questions": "SELECT * FROM lms_quiz_questions ORDER BY id",
}
failed = 0


def check(name, ok, detail=""):
    global failed
    print(f"{'  ok  ' if ok else '  FAIL'} {name}")
    if not ok:
        failed += 1
        print(f"        {detail}")


def tool(name):
    found = shutil.which(name)
    linux = sorted(glob.glob(f"/usr/lib/postgresql/*/bin/{name}"))
    brew = sorted(glob.glob(f"/opt/homebrew/opt/postgresql*/bin/{name}"))
    if not (found or linux or brew):
        sys.exit(f"FAIL: {name} was not found, so nothing was tested.")
    return found or (linux or brew)[-1]


def run(*args, **kw):
    done = subprocess.run([str(a) for a in args], capture_output=True, text=True, **kw)
    if done.returncode:
        sys.exit(f"FAIL: {os.path.basename(str(args[0]))} could not run, so nothing was tested.\n"
                 f"{done.stdout[-1500:]}{done.stderr[-1500:]}")
    return done.stdout


class Server:
    def __init__(self, folder):
        self.folder, self.data = folder, folder / "data"
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            self.port = s.getsockname()[1]
        (folder / "pw").write_text(PASSWORD)
        run(tool("initdb"), "-D", self.data, "-U", "fixture_user", "--pwfile", folder / "pw",
            "-A", "scram-sha-256", "-E", "UTF8", "--locale=C")
        self.ca = self.authority("ca")
        self.other_ca = self.authority("other")
        run("openssl", "req", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=localhost",
            "-keyout", self.data / "server.key", "-out", folder / "server.csr")
        (folder / "san").write_text("subjectAltName=DNS:localhost\n")
        run("openssl", "x509", "-req", "-in", folder / "server.csr", "-CA", folder / "ca.crt",
            "-CAkey", folder / "ca.key", "-CAcreateserial", "-days", "2", "-extfile",
            folder / "san", "-out", self.data / "server.crt")
        (self.data / "server.key").chmod(0o600)
        # A short socket folder: the path limit is about 100 characters.
        self.sockets = tempfile.mkdtemp(prefix="clpg", dir="/tmp")
        run(tool("pg_ctl"), "-D", self.data, "-w", "-l", folder / "log", "-o",
            f"-p {self.port} -c ssl=on -c listen_addresses=localhost "
            f"-c unix_socket_directories={self.sockets}", "start",
            env={**os.environ, "LC_ALL": "C"})  # macOS Postgres refuses to start with no locale
        self.url = f"postgresql://fixture_user:{PASSWORD}@localhost:{self.port}/fixturedb"
        with psycopg.connect(self.url.replace("fixturedb", "postgres"), autocommit=True) as c:
            c.execute("CREATE DATABASE fixturedb")

    def authority(self, name):
        run("openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj",
            f"/CN=made-up {name}", "-addext", "basicConstraints=critical,CA:TRUE",
            "-keyout", self.folder / f"{name}.key", "-out", self.folder / f"{name}.crt")
        return base64.b64encode((self.folder / f"{name}.crt").read_bytes()).decode()

    def stop(self):
        subprocess.run([tool("pg_ctl"), "-D", str(self.data), "-m", "immediate", "stop"],
                       capture_output=True)
        shutil.rmtree(self.sockets, ignore_errors=True)


def choose():
    """A real published course with an approved quiz, and any other course in the catalogue."""
    courses = cl.read_json(cl.CATALOG)["courses"]
    for course in courses:
        os.environ.update(SLUG=course["slug"], GITHUB_REF="refs/heads/main")
        try:
            cl.allowed_course()
            cl.quiz_plan(course["slug"])
        except cl.Stop:
            continue
        return course, next(c for c in courses if c["slug"] != course["slug"])
    sys.exit("FAIL: no course in the catalogue can be loaded, so nothing was tested.")


def main(folder):
    server = Server(folder)
    try:
        exercise(server, folder)
    finally:
        server.stop()


def exercise(server, folder):
    run(REPO / "node_modules/.bin/prisma", "migrate", "deploy", cwd=REPO,
        env={**os.environ, "DATABASE_URL": server.url, "DIRECT_URL": server.url})
    os.environ["RUNNER_TEMP"] = str(folder)
    course, other = choose()
    slug = course["slug"]
    print(f"course under test: {slug}")
    db = psycopg.connect(server.url, autocommit=True)

    def grab(queries):
        return {k: db.execute(q).fetchall() for k, q in queries.items()}

    def step(name, numbers=None, ca=server.ca):
        (folder / "carsi-db-ca.b64").write_text(ca)
        for f in ("output", "summary"):
            (folder / f).unlink(missing_ok=True)
        if name != "state":
            (folder / "course-load-state").unlink(missing_ok=True)
        env = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "SLUG": slug,
               "GITHUB_REF": "refs/heads/main", "RUNNER_TEMP": str(folder),
               "GITHUB_OUTPUT": str(folder / "output"), "PYTHONDONTWRITEBYTECODE": "1",
               "GITHUB_STEP_SUMMARY": str(folder / "summary"),
               "DATABASE_URL": server.url + "?sslmode=require"}
        env.update({f"PREVIEW_{k.upper()}": v for k, v in (numbers or {}).items()})
        done = subprocess.run([sys.executable, str(HERE / "course_load.py"), name], env=env,
                              capture_output=True, text=True)
        log = done.stdout + done.stderr + "".join(
            (folder / f).read_text() for f in ("output", "summary") if (folder / f).exists())
        leaks = [x for x in (PASSWORD, "fixture_user", "fixturedb", "Madeup", "example.invalid",
                             str(server.port), *(i for i, _, _ in LEARNERS)) if x in log]
        if leaks:
            check(f"{name} prints no login and no learner", False, f"{len(leaks)} found")
        return done.returncode, log

    def preview():
        code, log = step("preview")
        out = folder / "output"
        numbers = dict(x.split("=") for x in out.read_text().split()) if out.exists() else {}
        return code, log, numbers

    def state(key):
        return cl.STATES[key] in step("state")[1]

    # 1. A course that is not on the site yet.
    code, log, numbers = preview()
    check("preview of a new course passes", code == 0 and numbers.get("exists") == "0", log)
    check("preview wrote nothing", not any(grab({**SNAPSHOTS, **CONTENT}).values()))
    code, log = step("load", numbers)
    check("load creates the course and its quiz", code == 0, log)
    check("state says both loaded", state("all-loaded"))
    lessons = [r[0] for r in db.execute(
        "SELECT l.id FROM lms_lessons l JOIN lms_modules m ON m.id = l.module_id "
        "JOIN lms_courses c ON c.id = m.course_id WHERE c.slug = %s", (slug,)).fetchall()]
    quizzes = [r[0] for r in db.execute("SELECT id FROM lms_quizzes").fetchall()]
    want = sum(len(m["lessons"]) for m in course["modules"])
    check("every lesson and quiz is there",
          len(lessons) == want and len(quizzes) == int(numbers.get("quizzes", -1)))

    # 2. Made-up learners with progress on every lesson and attempts on every quiz.
    for learner, name, full in LEARNERS:
        db.execute("INSERT INTO lms_users (id, email, hashed_password, full_name) "
                   "VALUES (%s, %s, 'x', %s)", (learner, f"{name}@example.invalid", full))
        db.execute("INSERT INTO lms_enrollments (id, student_id, course_id, status) SELECT "
                   "gen_random_uuid(), %s, id, 'active' FROM lms_courses WHERE slug = %s",
                   (learner, slug))
        for lesson in lessons:
            db.execute("INSERT INTO lms_lesson_progress (id, student_id, lesson_id, completed, "
                       "checkpoint, completed_at) VALUES (gen_random_uuid(), %s, %s, true, "
                       "'{\"at\": 7}', now())", (learner, lesson))
        for quiz in quizzes:
            db.execute("INSERT INTO lms_quiz_attempts (id, quiz_id, student_id, score_percent, "
                       "passed, answers) VALUES (gen_random_uuid(), %s, %s, 90, true, '[1]')",
                       (quiz, learner))
    before = grab(SNAPSHOTS)
    check("made-up learners are in place", len(before["progress"]) == 2 * want
          and len(before["enrolments"]) == 2 and len(before["attempts"]) == 2 * len(quizzes))

    # 3. The live copy has drifted; loading brings it back and touches no learner row.
    db.execute("UPDATE lms_courses SET title = 'Old', price_aud = 1 WHERE slug = %s", (slug,))
    db.execute("UPDATE lms_lessons SET content_body = 'old' WHERE id = %s", (lessons[0],))
    code, log, numbers = preview()
    check("preview shows the difference", code == 0 and numbers.get("lessons_differ") == "1"
          and numbers.get("progress") == str(2 * want) and "Live title: DIFFERENT" in log, log)
    code, log = step("load", numbers)
    check("load updates the live course", code == 0, log)
    check("progress, enrolments, attempts and learners are identical", grab(SNAPSHOTS) == before)
    title, price = db.execute("SELECT title, price_aud FROM lms_courses WHERE slug = %s",
                              (slug,)).fetchone()
    check("title and price are the repository's",
          title == course["title"] and price == cl.price_of(course))

    # 4. Refusals. Each compares every row of every table, before and after.
    def refuses(name, reason, action):
        rows = grab({**SNAPSHOTS, **CONTENT})
        code, log = action()
        check(f"{name}: refused with its own reason", code == 1 and cl.REASONS[reason] in log, log)
        check(f"{name}: nothing was written", grab({**SNAPSHOTS, **CONTENT}) == rows)

    refuses("a certificate from another CA", "import-refused",
            lambda: step("preview", ca=server.other_ca))

    code, log, numbers = preview()
    db.execute("DELETE FROM lms_enrollments WHERE student_id = %s", (LEARNERS[1][0],))
    refuses("an enrolment changed since the preview", "differs", lambda: step("load", numbers))
    check("state says nothing was written", state("none"))

    extra = "99999999-9999-4999-8999-999999999999"
    module = db.execute("SELECT module_id FROM lms_lessons WHERE id = %s",
                        (lessons[0],)).fetchone()[0]
    db.execute("INSERT INTO lms_lessons (id, module_id, title, content_type, order_index) "
               "VALUES (%s, %s, 'Only on the live site', 'text', 99)", (extra, module))
    code, log, numbers = preview()
    check("a live-only lesson with no progress is shown as a removal",
          code == 0 and numbers.get("lessons_remove") == "1", log)
    db.execute("INSERT INTO lms_lesson_progress (id, student_id, lesson_id) VALUES "
               "(gen_random_uuid(), %s, %s)", (LEARNERS[0][0], extra))
    refuses("progress at risk in the preview", "at-risk", lambda: preview()[:2])
    refuses("progress at risk since the preview", "at-risk", lambda: step("load", numbers))
    db.execute("DELETE FROM lms_lessons WHERE id = %s", (extra,))

    # 5. The real seeder refuses a quiz id that belongs to another course, after the course loaded.
    before = grab(SNAPSHOTS)
    db.execute("INSERT INTO lms_courses (id, slug, title, instructor_id, status, price_aud) SELECT "
               "gen_random_uuid(), %s, 'Other', instructor_id, 'draft', 0 FROM lms_courses "
               "WHERE slug = %s", (other["slug"], slug))
    db.execute("UPDATE lms_courses SET title = 'Old' WHERE slug = %s", (slug,))
    db.execute("UPDATE lms_quizzes SET course_id = (SELECT id FROM lms_courses WHERE slug = %s) "
               "WHERE id = %s", (other["slug"], quizzes[0]))
    code, log, numbers = preview()
    code, log = step("load", numbers)
    check("quiz step failing after the course loaded fails the run",
          code == 1 and cl.REASONS["quiz-failed"] in log, log)
    check("state says course loaded, quiz not finished", state("course-loaded"))
    title = db.execute("SELECT title FROM lms_courses WHERE slug = %s", (slug,)).fetchone()[0]
    check("the course really was loaded", title == course["title"])
    check("learner rows are identical after the failed quiz step", grab(SNAPSHOTS) == before)
    db.close()


if __name__ == "__main__":
    work = pathlib.Path(tempfile.mkdtemp(prefix="clpg-", dir="/tmp"))  # short: socket paths are limited
    try:
        main(work)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print(f"course load against Postgres: {failed} failed")
    sys.exit(1 if failed else 0)
