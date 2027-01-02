"""The private lesson copy against a real, throwaway Postgres: python3 db/ops/test_lesson_copy_db.py

Runs lesson_copy.py as the workflow does, with the real schema (every file in prisma/migrations),
the driver from the workflow's own hash lock and made-up lessons, then opens the file with
lesson_copy_open.py and compares it with what was put in. It also proves that nothing in the
database changed, that quiz answers and learners are not in the copy, and that a real database
error prints no login.

It ALWAYS starts its own server, on this machine, in a temporary folder that is deleted afterwards.
It never reads DATABASE_URL, so it cannot reach any other database. Needs initdb, pg_ctl, openssl
and Python 3.12. There is no skip: anything missing is a failure.
"""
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

if not os.environ.get("LESSON_COPY_VENV"):
    # The driver exactly as the workflow installs it, in a temporary environment.
    folder = tempfile.mkdtemp(prefix="lesson-copy-venv-")
    try:
        python = shutil.which("python3.12") or sys.exit("FAIL: python3.12 was not found, so "
                                                        "nothing was tested.")
        subprocess.run([python, "-m", "venv", folder], check=True)
        inside = os.path.join(folder, "bin", "python3")
        subprocess.run([inside, "-m", "pip", "install", "--quiet", "--disable-pip-version-check",
                        "--require-hashes", "--only-binary", ":all:", "-r",
                        str(HERE / "lesson-copy-requirements.txt")], check=True)
        sys.exit(subprocess.run([inside, __file__],
                                env={**os.environ, "LESSON_COPY_VENV": "1"}).returncode)
    finally:
        shutil.rmtree(folder, ignore_errors=True)

import psycopg  # noqa: E402

sys.path.insert(0, str(HERE))
import lesson_copy as lc  # noqa: E402
import lesson_copy_open as opener  # noqa: E402
from test_lesson_copy import make_key  # noqa: E402

PASSWORD = "-".join(["made", "up", "word", "853"])
ANSWER = "Made-up quiz answer that must not be copied"
LEARNER = "casey.madeup" + "@" + "example.invalid"
OUTSIDE = "Made-up lesson from a course that is not on the list"
failed = 0


def check(name, ok, detail=""):
    global failed
    print(f"{'  ok  ' if ok else '  FAIL'} {name}")
    if not ok:
        failed += 1
        print(f"        {detail}")


def tool(name):
    found = shutil.which(name) or next(iter(sorted(
        glob.glob(f"/usr/lib/postgresql/*/bin/{name}")
        + glob.glob(f"/opt/homebrew/opt/postgresql*/bin/{name}"), reverse=True)), None)
    return found or sys.exit(f"FAIL: {name} was not found, so nothing was tested.")


def run(*args, **kw):
    done = subprocess.run([str(a) for a in args], capture_output=True, text=True, **kw)
    if done.returncode:
        sys.exit(f"FAIL: {os.path.basename(str(args[0]))} could not run, so nothing was tested.\n"
                 f"{done.stdout[-1500:]}{done.stderr[-1500:]}")


def main(folder):
    data, env = folder / "data", {**os.environ, "LC_ALL": "C"}
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    (folder / "pw").write_text(PASSWORD)
    run(tool("initdb"), "-D", data, "-U", "fixture_user", "--pwfile", folder / "pw",
        "-A", "scram-sha-256", "-E", "UTF8", "--locale=C", env=env)
    try:
        run(tool("pg_ctl"), "-D", data, "-w", "-l", folder / "log", "-o",
            f"-p {port} -c listen_addresses=localhost -c unix_socket_directories={folder}",
            "start", env=env)
        url = f"postgresql://fixture_user:{PASSWORD}@localhost:{port}/"
        with psycopg.connect(url + "postgres", autocommit=True) as c:
            c.execute("CREATE DATABASE fixturedb")
        with psycopg.connect(url + "fixturedb", autocommit=True) as db:
            exercise(db, url + "fixturedb", folder, port)
    finally:
        subprocess.run([tool("pg_ctl"), "-D", str(data), "-m", "immediate", "stop"],
                       capture_output=True)


def fill(db):
    """Two modules a course, stored out of order, with awkward text. Returns what a copy must hold."""
    learner = db.execute("INSERT INTO lms_users (id, email, hashed_password, full_name) VALUES "
                         "(gen_random_uuid(), %s, 'x', 'Casey Madeup') RETURNING id",
                         (LEARNER,)).fetchone()[0]
    want = {}
    for n, slug in enumerate([*lc.SLUGS, "a-course-that-is-not-listed"]):
        course = db.execute(
            "INSERT INTO lms_courses (id, slug, title, instructor_id, status, price_aud, "
            "duration_hours) VALUES (gen_random_uuid(), %s, %s, %s, 'published', 10, 1.5) "
            "RETURNING id", (slug, f"Course {n} \u2013 \u201cquoted\u201d", learner)).fetchone()[0]
        modules = []
        for m in (2, 1):
            module = db.execute("INSERT INTO lms_modules (id, course_id, title, order_index) VALUES "
                                "(gen_random_uuid(), %s, %s, %s) RETURNING id",
                                (course, f"Module {m}", m)).fetchone()[0]
            lessons = []
            for i in (3, 1, 2):
                body = None if i == 3 else (
                    OUTSIDE if slug not in lc.SLUGS else
                    f"<p>Lesson {n}.{m}.{i}: 5\u00a0\u00b0C & \"drying\" \\ mould\r\n\t\U0001f4a7</p>" * 40)
                db.execute("INSERT INTO lms_lessons (id, module_id, title, content_type, "
                           "content_body, order_index, duration_minutes) VALUES "
                           "(gen_random_uuid(), %s, %s, 'text', %s, %s, %s)",
                           (module, f"Lesson {i}", body, i, None if i == 2 else i))
                lessons.append({"order": i, "title": f"Lesson {i}", "type": "text",
                                "minutes": None if i == 2 else i, "body": body})
            modules.append({"order": m, "title": f"Module {m}",
                            "lessons": sorted(lessons, key=lambda x: x["order"])})
        for q in range(n % 3):
            quiz = db.execute("INSERT INTO lms_quizzes (id, course_id, title) VALUES "
                              "(gen_random_uuid(), %s, 'Quiz') RETURNING id", (course,)).fetchone()[0]
            db.execute("INSERT INTO lms_quiz_questions (id, quiz_id, question_text, options, "
                       "correct_index, explanation) SELECT gen_random_uuid(), %s, %s, "
                       "jsonb_build_array(%s::text), 0, %s FROM generate_series(1, 5)",
                       (quiz, ANSWER, ANSWER, ANSWER))
        if slug in lc.SLUGS:
            want[slug] = {"title": f"Course {n} \u2013 \u201cquoted\u201d", "status": "published",
                          "duration_hours": 1.5, "quiz_questions": 5 * (n % 3),
                          "modules": sorted(modules, key=lambda x: x["order"])}
    return want


def exercise(db, url, folder, port):
    for path in sorted((REPO / "prisma/migrations").glob("*/migration.sql")):
        db.execute(path.read_text(encoding="utf-8"))
    want = fill(db)
    tables = [t for (t,) in db.execute("SELECT tablename FROM pg_tables WHERE schemaname = "
                                       "'public' ORDER BY 1").fetchall()]

    def snapshot():
        return {t: db.execute(f'SELECT md5(coalesce(string_agg(x::text, chr(10) ORDER BY x::text), '
                              f"'')) FROM \"{t}\" x").fetchone()[0] for t in tables}

    key, pem, pin = make_key(folder)
    ops, temp = folder / "repo/db/ops", folder / "runner-temp"
    ops.mkdir(parents=True)
    temp.mkdir()
    for name in ("lesson_copy.py", "dburl.py"):
        shutil.copy(HERE / name, ops)
    (ops / "lesson-copy-recipient.pem").write_text(pem)

    def copy(login=url + "?sslmode=disable"):
        done = subprocess.run([sys.executable, str(ops / "lesson_copy.py"), "copy"], env={
            "PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "RUNNER_TEMP": str(temp),
            "GITHUB_REF": "refs/heads/main", "RECIPIENT_SHA256": pin, "DATABASE_URL": login,
            "PYTHONDONTWRITEBYTECODE": "1"}, capture_output=True, text=True)
        log = done.stdout + done.stderr
        leaks = [x for x in (PASSWORD, "fixture_user", "fixturedb", str(port), "Madeup", LEARNER,
                             ANSWER, OUTSIDE, "drying\"", "Lesson 1") if x in log]
        check("the log holds no login, lesson or person", not leaks, f"{len(leaks)} found")
        return done.returncode, log

    before = snapshot()
    code, log = copy()
    check("the copy finishes", code == 0 and "17 of 17" in log, log)
    check("nothing in any table changed", snapshot() == before and len(tables) > 20, len(tables))
    sealed = temp / lc.OUTPUT
    check("only the encrypted file is on disk", [p.name for p in temp.iterdir()] == [lc.OUTPUT])
    plain = opener.decrypt(str(sealed), key).decode()
    check("no answer, person or unlisted course is inside",
          not [x for x in (ANSWER, LEARNER, "Madeup", OUTSIDE, "not-listed") if x in plain])

    opened = folder / "opened"
    opener.open_copy(str(sealed), str(opened), key=key)
    got = {}
    for path in opened.glob("*.live-copy.json"):
        item = json.loads(path.read_text(encoding="utf-8"))
        if path.name != "MANIFEST.live-copy.json":
            item.pop("updated_at")
            item.pop("kind")
            got[item.pop("slug")] = item
    check("the opened copy equals what was put in", got == want,
          [s for s in want if got.get(s) != want[s]])

    # Refusals, each with the real server.
    sealed.unlink()
    db.execute("UPDATE lms_lessons SET content_body = %s WHERE id = (SELECT l.id FROM lms_lessons l "
               "JOIN lms_modules m ON m.id = l.module_id JOIN lms_courses c ON c.id = m.course_id "
               "WHERE c.slug = %s LIMIT 1)", (f"Ask {LEARNER}", lc.SLUGS[4]))
    code, log = copy()
    check("a planted email stops the copy, with slug and count only",
          code == 1 and log.splitlines()[0] == f"{lc.SLUGS[4]}: 1 possible people-data hit(s)"
          and not sealed.exists(), log)
    db.execute("ALTER TABLE lms_lessons RENAME COLUMN content_body TO moved")
    code, log = copy()
    check("a real database error stops the copy", code == 1 and lc.REASONS["read-failed"] in log
          and not sealed.exists(), log)

    # Ask the server itself, through the function the job uses.
    real, lc.SELECT = lc.SELECT, ("SELECT 'x', jsonb_build_object('slug', 'x', 'read_only', "
                                  "current_setting('transaction_read_only')) WHERE %s::text[] IS NOT NULL")
    try:
        check("the job's own transaction is read only",
              lc.read_courses(url + "?sslmode=disable")[0]["read_only"] == "on")
    finally:
        lc.SELECT = real


if __name__ == "__main__":
    work = pathlib.Path(tempfile.mkdtemp(prefix="lcpg-", dir="/tmp"))  # short: socket paths are limited
    try:
        main(work)
    finally:
        shutil.rmtree(work, ignore_errors=True)
    print(f"private lesson copy against Postgres: {failed} failed")
    sys.exit(1 if failed else 0)
