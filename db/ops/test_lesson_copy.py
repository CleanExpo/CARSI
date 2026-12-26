"""Tests for the private lesson copy and lesson-copy.yml: python3 db/ops/test_lesson_copy.py

No network and no database. Each test builds a throwaway folder holding the real scripts, a key made
for the test and a stand-in for psycopg, then runs lesson_copy.py as a separate process, exactly as
the workflow does. Every lesson, login and contact here is made up. After every run, anything
printed or left on disk is searched for all of them, so any test also fails if one is readable.
The real Postgres is exercised by test_lesson_copy_db.py.
"""
import base64
import contextlib
import copy
import hashlib
import io
import json
import os
import pathlib
import re
import shutil
import ssl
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
import lesson_copy as lc  # noqa: E402
import lesson_copy_open as opener  # noqa: E402

# Assembled at run time: not a real login, and never written as one in this file.
PASSWORD = "-".join(["made", "up", "word", "853"])
HOST = ".".join(["db-fixture", "invalid"])
LOGIN = "postgresql" + "://fixture_user:" + PASSWORD + "@" + HOST + ":25060/fixturedb?sslmode=require"
EMAIL = "casey.learner" + "@" + "example.invalid"
MOBILE = " ".join(["0491", "570", "156"])  # reserved by ACMA for use in fiction
LESSON = "Made-up lesson words that must never be readable in public"
TITLE = "Made-up lesson title"
PRIVATE = (PASSWORD, HOST, "fixture_user", "fixturedb", EMAIL, MOBILE, LESSON, TITLE)


def course(slug, body=LESSON, **changes):
    return {"slug": slug, "title": "Made-up course", "status": "published", "duration_hours": 1.5,
            "updated_at": "2026-12-26T18:24:15.021234+00:00", "quiz_questions": 7,
            "modules": [{"order": 1, "title": "One", "lessons": [
                {"order": 1, "title": TITLE, "type": "text", "minutes": 4, "body": body},
                {"order": 2, "title": "Empty", "type": "video", "minutes": None, "body": None}]}],
            **changes}


ALL = [course(s) for s in lc.SLUGS]

FAKE_PSYCOPG = '''
import json, logging, os
HERE = os.path.dirname(os.path.abspath(__file__))
def log(what): open(os.path.join(HERE, "calls.jsonl"), "a").write(json.dumps(what) + "\\n")
class OperationalError(Exception): pass
class Cur:
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def execute(self, sql, args=None):
        log(["sql", sql, args])
        self.rows = json.load(open(os.path.join(HERE, "rows.json")))
        if sql.lstrip().startswith("SELECT") and isinstance(self.rows, str):
            logging.getLogger("psycopg").warning(self.rows)
            raise OperationalError(self.rows)
        return self
    def fetchall(self): return self.rows
class Conn:
    read_only = None
    def __init__(self): log(["connect"])
    def __enter__(self): return self
    def __exit__(self, *a): return False
    def cursor(self): log(["read_only", self.read_only]); return Cur()
    def rollback(self): log(["rollback"])
def connect(url, **kw): return Conn()
'''


def make_key(folder):
    """A key pair for one test. The private half never leaves its throwaway folder."""
    key, cert = folder / "test.key", folder / "test.pem"
    subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2",
                    "-subj", "/CN=made-up", "-keyout", key, "-out", cert],
                   check=True, capture_output=True)
    pem = cert.read_text().strip()
    return key.read_bytes(), pem, hashlib.sha256(ssl.PEM_cert_to_DER_cert(pem)).hexdigest()


class Case(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.keys = pathlib.Path(tempfile.mkdtemp(prefix="lesson-copy-keys-"))
        cls.addClassCleanup(shutil.rmtree, cls.keys, True)
        cls.key, cls.pem, cls.pin = make_key(cls.keys)

    def setUp(self):
        self.root = pathlib.Path(tempfile.mkdtemp(prefix="lesson-copy-"))
        self.addCleanup(shutil.rmtree, self.root, True)
        self.ops, self.temp = self.root / "db/ops", self.root / "runner-temp"
        self.ops.mkdir(parents=True)
        self.temp.mkdir()
        for name in ("lesson_copy.py", "dburl.py"):
            shutil.copy(HERE / name, self.ops)
        (self.ops / "psycopg.py").write_text(FAKE_PSYCOPG)
        (self.ops / "lesson-copy-recipient.pem").write_text(self.pem + "\n")
        self.file = self.temp / lc.OUTPUT
        self.returns(ALL)

    def returns(self, courses):
        rows = courses if isinstance(courses, str) else [
            c if isinstance(c, list) else [c.get("slug"), c] for c in courses]
        (self.ops / "rows.json").write_text(json.dumps(rows))

    def calls(self):
        path = self.ops / "calls.jsonl"
        return [json.loads(x) for x in path.read_text().splitlines()] if path.exists() else []

    def run_step(self, step="copy", private=PRIVATE, **env):
        full = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "GITHUB_SHA": "a" * 40,
                "GITHUB_REF": "refs/heads/main", "RUNNER_TEMP": str(self.temp),
                "GITHUB_RUN_ID": "42", "PYTHONDONTWRITEBYTECODE": "1",
                "GITHUB_STEP_SUMMARY": str(self.root / "summary"),
                "GITHUB_OUTPUT": str(self.root / "output"), "TMPDIR": str(self.temp),
                "RECIPIENT_SHA256": self.pin, "DATABASE_URL": LOGIN, **env}
        done = subprocess.run([sys.executable, "db/ops/lesson_copy.py", step], cwd=self.root,
                              env=full, capture_output=True)
        self.log = (done.stdout + done.stderr).decode()
        left = [p for p in self.temp.rglob("*") if p.is_file()]
        left += [p for p in (self.root / "summary", self.root / "output") if p.exists()]
        for what in (done.stdout + done.stderr, *(p.read_bytes() for p in left)):
            for text in private:
                self.assertNotIn(text.encode(), what)
        self.assertNotIn("Traceback", self.log)
        self.assertLessEqual({p.name for p in left}, {lc.OUTPUT}, "only the encrypted file is left")
        return done.returncode

    def refused(self, reason, step="copy", **env):
        self.file.write_bytes(b"an older file")
        self.assertEqual(self.run_step(step, **env), 1, self.log)
        self.assertIn(lc.REASONS[reason], self.log)
        if step == "copy" and reason not in ("not-main", "wrong-key"):
            self.assertFalse(self.file.exists(), "nothing is left to upload")

    def opened(self):
        return json.loads(opener.decrypt(str(self.file), self.key))


class Copy(Case):
    def test_copies_and_opens_again(self):
        self.assertEqual(self.run_step(), 0, self.log)
        document = self.opened()
        self.assertEqual(document["courses"], ALL)
        self.assertEqual((document["kind"], document["missing"], document["run"]), (lc.MARK, [], "42"))

    def test_log_holds_slugs_and_counts_only(self):
        self.run_step()
        lines = [f"{s}: 1 modules, 2 lessons (1 with no text), 7 quiz questions" for s in lc.SLUGS]
        self.assertEqual(self.log.splitlines(),
                         [*lines, "Copied and encrypted: 17 of 17 courses. Nothing was changed."])

    def test_every_file_has_its_own_random_key(self):
        self.run_step()
        first = self.file.read_bytes()
        self.run_step()
        self.assertNotEqual(first[-1000:], self.file.read_bytes()[-1000:])

    def test_one_read_only_select_of_the_listed_courses(self):
        self.run_step()
        calls = self.calls()
        self.assertEqual([c[0] for c in calls], ["connect", "read_only", "sql", "sql", "rollback"])
        self.assertIs(calls[1][1], True)
        self.assertEqual(calls[2][1], "SET LOCAL statement_timeout = '60s'")
        self.assertEqual(calls[3][1:], [lc.SELECT, [list(lc.SLUGS)]])

    def test_select_names_no_answer_and_no_person(self):
        self.assertEqual(set(re.findall(r"\blms_\w+", lc.SELECT)), {
            "lms_courses", "lms_modules", "lms_lessons", "lms_quizzes", "lms_quiz_questions"})
        self.assertEqual(set(re.findall(r"\bx\.(\w+)", lc.SELECT)), {"quiz_id"})
        self.assertNotIn("*", lc.SELECT.replace("count(*)", ""))
        self.assertNotRegex(lc.SELECT, r"(?i)insert|update |delete|instructor|student|email|answer|"
                                       r"correct|explan|option|question_text|;")

    def test_a_missing_course_is_named_and_the_rest_still_copied(self):
        self.returns(ALL[1:])
        self.assertEqual(self.run_step(), 0, self.log)
        self.assertIn(f"::warning::Not found on the live site: {lc.SLUGS[0]}", self.log)
        self.assertEqual(self.opened()["missing"], [lc.SLUGS[0]])


class Refusals(Case):
    def test_wrong_branch(self):
        for ref in ("refs/heads/feature", "refs/tags/main", "refs/heads/main2", ""):
            for step in ("check", "copy"):
                self.refused("not-main", step, GITHUB_REF=ref)
        self.assertEqual(self.calls(), [])

    def test_wrong_public_key(self):
        other = pathlib.Path(tempfile.mkdtemp(dir=self.keys))
        _key, pem, pin = make_key(other)
        committed = self.ops / "lesson-copy-recipient.pem"
        for text, want in ((pem, self.pin), (self.pem, pin), (self.pem, ""), (self.pem, "0" * 64),
                           (self.pem + "\n" + pem, self.pin), ("", self.pin), ("nonsense", self.pin)):
            committed.write_text(text)
            for step in ("check", "copy"):
                self.refused("wrong-key", step, RECIPIENT_SHA256=want)
        self.assertEqual(self.calls(), [], "checked before any connection")

    def test_a_course_outside_the_list(self):
        for extra in (course("some-other-course"), ALL[0]):
            self.returns([*ALL, extra])
            self.refused("not-listed")
            self.assertNotIn("some-other-course", self.log)

    def test_a_row_whose_name_is_not_its_course(self):
        self.returns([[lc.SLUGS[1], ALL[0]]])
        self.refused("bad-shape")

    def test_no_courses(self):
        self.returns([])
        self.refused("no-courses")

    def test_an_unexpected_field_at_any_level(self):
        for place in (lambda c: c, lambda c: c["modules"][0], lambda c: c["modules"][0]["lessons"][0]):
            for change in ({"student_id": "x"}, {"title": {"email": "x"}}, {"title": ["x"]}, None):
                bad = copy.deepcopy(ALL[0])
                if change is None:
                    del place(bad)["title"]
                else:
                    place(bad).update(change)
                self.returns([bad])
                self.refused("bad-shape")

    def test_planted_email_or_phone(self):
        hidden = [EMAIL, EMAIL.replace("@", "&#64;"), EMAIL.replace("@", "%40"),
                  EMAIL.replace("@", "\u200b@"), f"<a href='mailto:{EMAIL}'>", MOBILE,
                  MOBILE.replace(" ", ""), "+61 491 570 156", "(07) 5550 1234", "tel:0755501234"]
        for text in hidden:
            for place in ("body", "title"):
                bad = copy.deepcopy(ALL)
                bad[3]["modules"][0]["lessons"][0][place] = f"Made up. Ask Casey, {text} or {text}."
                self.returns(bad)
                self.refused("people-data")
                self.assertEqual(self.log.splitlines()[:-1],
                                 [f"{lc.SLUGS[3]}: 2 possible people-data hit(s)"])

    def test_every_free_text_field_is_searched(self):
        for place, field in ((lambda c: c, "title"), (lambda c: c, "status"),
                             (lambda c: c["modules"][0], "title"),
                             (lambda c: c["modules"][0]["lessons"][0], "type")):
            bad = copy.deepcopy(ALL)
            place(bad[5])[field] = f"Ask {EMAIL}"
            self.returns(bad)
            self.refused("people-data")

    def test_database_error_holding_a_login_and_a_lesson(self):
        self.returns(f'connection to "{LOGIN}" failed; row: {LESSON} {EMAIL}')
        self.refused("read-failed")
        self.refused("no-login", DATABASE_URL="nonsense " + PASSWORD)

    def test_something_unexpected_breaks(self):
        (self.ops / "dburl.py").write_text(
            "class BadUrl(Exception): pass\ndef normalise(raw): raise RuntimeError(raw)\n")
        self.assertEqual(self.run_step(), 1)
        self.assertIn("unexpected RuntimeError", self.log)
        self.assertFalse(self.file.exists())

    def test_encryption_failure(self):
        """An openssl that fails, or says it worked and hands back the text, never leaves a file."""
        tools = self.root / "tools"
        tools.mkdir()
        real = shutil.which("openssl")
        aes = f'exec {real} "$@"\n'
        oid = "".join(f"\\{byte:03o}" for byte in lc.CMS_CIPHER)
        for name, script in {
            "exit 1 and a noisy error": f"cat >&2; echo '{LOGIN}' >&2; exit 1\n",
            "the text itself": "exec cat\n",
            "the text, longer": "cat; head -c 9000 /dev/zero\n",
            "nothing": "cat > /dev/null\n",
            "a good file but exit 1": f'{real} "$@"; exit 1\n',
            "a weaker cipher": aes.replace('"$@"', '$(echo "$@" | sed s/-aes-256-gcm/-aes-128-gcm/)'),
            "something else that names the cipher":
                f"cat > /dev/null; printf '{oid}'; head -c 90000 /dev/zero\n",
            "another kind of file": aes.replace('"$@"', '$(echo "$@" | sed s/-aes-256-gcm/-aes-128-cbc/)'),
            "a real file, then the text": f"cat > '{tools}/in'; {real} \"$@\" < '{tools}/in'; "
                                          f"cat '{tools}/in'; rm '{tools}/in'\n",
        }.items():
            with self.subTest(name):
                (tools / "openssl").write_text("#!/bin/sh\n" + script)
                (tools / "openssl").chmod(0o755)
                path = f"{tools}:{os.environ['PATH']}"
                self.refused("encrypt-failed", PATH=path)
                self.refused("encrypt-failed", "check", PATH=path)
        (tools / "openssl").unlink()
        for name in ("cat", "sh"):
            (tools / name).symlink_to(shutil.which(name))
        self.refused("encrypt-failed", PATH=str(tools))

    def test_openssl_is_never_given_the_login(self):
        tools = self.root / "tools"
        tools.mkdir()
        (tools / "openssl").write_text('#!/bin/sh\n[ -z "$DATABASE_URL" ] || exit 1\n'
                                       f'exec {shutil.which("openssl")} "$@"\n')
        (tools / "openssl").chmod(0o755)
        self.assertEqual(self.run_step(PATH=f"{tools}:{os.environ['PATH']}"), 0, self.log)

    def test_unknown_step(self):
        self.refused("usage", "help")

    def test_check_never_reads_the_login(self):
        self.assertEqual(self.run_step("check", DATABASE_URL=""), 0, self.log)
        self.assertEqual(self.calls(), [])


class People(unittest.TestCase):
    def test_personal_numbers_are_found(self):
        for text in ("0491 570 156", "0491570156", "0491 57 01 56", "0491.570.156", "+61 491 570 156",
                     "+61 (0)491 570 156", "0061 491 570 156", "(02) 5550 1234", "03-5550-1234",
                     "0755501234", "021 555 1234", "09 555 1234", "+64 21 555 1234",
                     "+1 415 555 0100", "0４91 570 156", "61 491 570 156", "0491/570/156",
                     "0491 570 156pm", "Ph0491570156", "<strong>0491</strong> 570 156",
                     "0491<br>570 156", "**0491** 570 156", "0491<!-- x --> 570 156"):
            self.assertEqual(lc.people_hits(f"ring {text}, now"), 1, text)

    def test_teaching_text_is_not(self):
        for text in ("1800 675 888", "13 11 26", "1300 224 636", "0800 611 116", "0800611116", "(0800 764 766)",
                     "000", "2025-07-25-113504", "20250725113504", "AS/NZS 4849.1:2003", "photo@2x.png",
                     "+10 20 30 40", "02 03 04 05 06 07 08", "0.0412 to 0.0755", "7722-84-1",
                     "particles 0.025 100 200 microns", "+10.5 (20.0) 30.25 45", "+61 1300 224 636",
                     "+61 1800 675 888", "07/2024 - 2025 2026",
                     "<td>0412</td><td>345</td><td>678</td>", "30 @ 5 m", "https://x.invalid/a-2025-07-25-113504.png"):
            self.assertEqual(lc.people_hits(f"use {text}, now"), 0, text)

    def test_an_email_split_by_tags_is_found(self):
        self.assertEqual(lc.people_hits(EMAIL.replace("@", "<b>@</b>")), 1)

    def test_a_very_long_word_does_not_use_up_the_job(self):
        began = time.monotonic()
        for one in ("A", "0", "<a", "+1"):
            lc.people_hits(one * 300_000)
        self.assertLess(time.monotonic() - began, 30)

    def test_the_repository_copy_of_the_listed_courses_would_pass(self):
        """A stricter pattern would stop the one approved run on ordinary lesson text."""
        catalog = json.loads((REPO / "data/seed/courses-catalog.json").read_text("utf-8"))
        found = {c["slug"]: c for c in catalog["courses"] if c["slug"] in lc.SLUGS}
        self.assertEqual(set(found), set(lc.SLUGS), "every listed slug is a real course")
        self.assertEqual(len(set(lc.SLUGS)), 17)
        for slug, item in found.items():
            text = "\n".join([item["title"], *(str(x) for m in item["modules"] for x in (
                m["title"], *(y for n in m["lessons"] for y in (n["title"], n.get("contentBody")))))])
            self.assertEqual(lc.people_hits(text), 0, slug)


class Open(Case):
    """The Mac mini's half, with the Keychain and gh replaced."""

    def setUp(self):
        super().setUp()
        self.assertEqual(self.run_step(), 0, self.log)
        self.folder = self.root / "private" / "live-copy"
        self.addCleanup(os.umask, os.umask(0o022))  # the usual one, which lets others read

    def open(self, *argv, key=None):
        out = io.StringIO()
        with mock.patch.object(opener, "private_key", lambda: key or self.key), \
                contextlib.redirect_stdout(out):
            code = opener.main(["x", *map(str, argv)])
        self.log = out.getvalue()
        for text in PRIVATE:
            self.assertNotIn(text, self.log)
        return code

    def test_writes_every_course_for_this_user_only(self):
        self.assertEqual(self.open("open", self.file, self.folder), 0, self.log)
        self.assertEqual({p.name for p in self.folder.iterdir()},
                         {f"{s}.live-copy.json" for s in (*lc.SLUGS, "MANIFEST")})
        self.assertEqual(self.folder.stat().st_mode & 0o777, 0o700)
        for path in self.folder.iterdir():
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
            self.assertIn(lc.MARK, path.read_text())
        for item in ALL:
            self.assertEqual(json.loads((self.folder / f"{item['slug']}.live-copy.json").read_text()),
                             {"kind": lc.MARK, **item})
        self.assertEqual(self.open("open", self.file, self.folder), 1, "never overwrites a copy")
        self.assertIn("already holds files", self.log)

    def test_refuses_a_git_checkout(self):
        for marker in (lambda p: p.mkdir(), lambda p: p.write_text("gitdir: elsewhere")):
            marker(self.root / ".git")
            self.assertEqual(self.open("open", self.file, self.folder), 1)
            self.assertIn("inside a git checkout", self.log)
            self.assertFalse(self.folder.exists())
            path = self.root / ".git"
            path.rmdir() if path.is_dir() else path.unlink()
        (self.root / ".git").mkdir()
        outside = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, outside, True)
        (outside / "link").symlink_to(self.temp)
        self.assertEqual(self.open("open", self.file, outside / "link"), 1, "through a link")
        self.assertIn("inside a git checkout", self.log)

    def test_refuses_another_key_or_a_changed_file(self):
        other = pathlib.Path(tempfile.mkdtemp(dir=self.keys))
        self.assertEqual(self.open("open", self.file, self.folder, key=make_key(other)[0]), 1)
        data = bytearray(self.file.read_bytes())
        data[len(data) // 2] ^= 1
        self.file.write_bytes(data)
        self.assertEqual(self.open("open", self.file, self.folder), 1)
        self.assertFalse(self.folder.exists())

    def test_repeats_the_runners_checks(self):
        for bad, reason in ((course("some-other-course"), "not-listed"),
                            (course(lc.SLUGS[0], body=EMAIL), "people-data")):
            sealed = lc.encrypt(json.dumps({"kind": lc.MARK, "courses": [bad]}).encode(), self.pem)
            self.file.write_bytes(sealed)
            self.assertEqual(self.open("open", self.file, self.folder), 1)
            self.assertIn(lc.REASONS[reason], self.log)
            self.assertFalse(self.folder.exists())

    def test_collect(self):
        def a_run(number, **changes):
            return {"id": number, "head_branch": "main", "event": "push",
                    "head_repository": {"full_name": opener.REPO}, **changes}

        def an_artifact(name, expired=False):
            return {"name": name, "expired": expired}

        def collect(runs, files, download=0, answer=0):
            """`files`: run number -> what GitHub lists for it."""
            self.asked = []

            def run(args, stdin=None, timeout=300):
                if args[0] != "gh":
                    return real(args, stdin, timeout)
                self.asked.append(args)
                if args[1] == "api":
                    number = re.search(r"/runs/(\d+)/artifacts", args[2])
                    reply = {"artifacts": files[int(number[1])]} if number else {"workflow_runs": runs}
                    return answer, json.dumps(reply).encode()
                if download == 0:
                    shutil.copy(self.file, args[args.index("--dir") + 1])
                return download, b""
            with mock.patch.object(opener, "quiet", run):
                return self.open("collect", self.folder)

        real, name = opener.quiet, "carsi-lesson-copy-"
        good = {77: [an_artifact(name + "77-2")]}
        self.assertEqual(collect([], {}), 3, "not there yet")
        for foreign in ({"event": "pull_request"}, {"head_branch": "other"}, {"head_repository": None},
                        {"head_repository": {"full_name": "someone/CARSI"}}):
            self.assertEqual(collect([a_run(77, **foreign)], good), 3, foreign)
        self.assertEqual(collect([], {}, answer=1), 1, "a failed read is not 'not yet'")
        for files in ([], [an_artifact(name + "77-2", True)], [an_artifact("something-else")]):
            self.assertEqual(collect([a_run(77)], {77: files}), 1)
            self.assertIn("one day is over", self.log)
        self.assertEqual(collect([a_run(77)], good, download=1), 1)
        self.assertFalse(self.folder.exists())
        # A newer run that was refused must not hide a good one.
        self.assertEqual(collect([a_run(78), a_run(77, event="workflow_dispatch")], {78: [], **good}),
                         0, self.log)
        self.assertEqual([x for x in self.asked[-1] if x in ("77", name + "77-2")], ["77", name + "77-2"])

    def test_the_wrong_openssl_is_named(self):
        """macOS's own openssl cannot open this format. The key must not get the blame."""
        tools = self.root / "tools"
        tools.mkdir()
        (tools / "openssl").write_text("#!/bin/sh\n[ $1 = version ] && echo LibreSSL 3.3.6 && exit 0\nexit 4\n")
        (tools / "openssl").chmod(0o755)
        with mock.patch.dict(os.environ, PATH=f"{tools}:/usr/bin:/bin"):
            with self.assertRaisesRegex(opener.Refused, "LibreSSL"):
                opener.decrypt(str(self.file), self.key)
        with mock.patch.dict(os.environ, PATH="/usr/bin:/bin"):
            self.open("nothing")
            self.assertTrue(os.environ["PATH"].startswith("/opt/homebrew/bin:"), "found from ssh or launchd")

    def test_the_private_key_goes_only_to_the_keychain(self):
        real, seen, item = opener.quiet, [], {}

        def keychain(args, stdin=None, timeout=300):
            seen.append(args)
            if args[0] != opener.SECURITY:
                return real(args, stdin, timeout)
            if args[1] == "-i":
                item["key"] = stdin.decode().split(" -w ")[1].strip()
                return 0, b""
            return (0, item["key"].encode() + b"\n") if item else (44, b"")
        out = io.StringIO()
        with mock.patch.object(opener, "quiet", keychain), contextlib.redirect_stdout(out), \
                mock.patch.object(lc, "RECIPIENT", str(self.root / "new.pem")):
            self.assertEqual(opener.main(["x", "make-key"]), 0, out.getvalue())
            made = dict(item)
            sealed = lc.encrypt(b"made-up text" * 100, lc.recipient(out.getvalue().split()[-1]))
            self.file.write_bytes(sealed)
            self.assertEqual(opener.decrypt(str(self.file), opener.private_key()), b"made-up text" * 100)
            self.assertEqual(opener.main(["x", "make-key"]), 1, "never replaces a key")
        self.assertEqual(item, made)
        secret = base64.b64decode(made["key"]).decode().splitlines()[1]
        shown = out.getvalue() + repr(seen) + (self.root / "new.pem").read_text()
        for text in (made["key"][:60], secret, "PRIVATE"):
            self.assertNotIn(text, shown)
        with mock.patch.object(opener, "quiet", lambda *a, **k: (44, b"")):
            self.assertRaisesRegex(opener.Refused, "not in this Mac's Keychain", opener.private_key)


class Workflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        def load(name):
            return json.loads(subprocess.run(
                ["node", "-e", "process.stdout.write(JSON.stringify(require('js-yaml').load("
                 "require('fs').readFileSync(process.argv[1],'utf8'))))",
                 str(REPO / ".github/workflows" / name)], cwd=REPO, check=True,
                capture_output=True, text=True).stdout)
        cls.wf, cls.db = load("lesson-copy.yml"), load("db-ops.yml")
        cls.jobs = cls.wf["jobs"]
        cls.steps = cls.jobs["copy"]["steps"]

    def test_starts_only_on_main_or_by_hand(self):
        self.assertEqual(self.wf["on"], {
            "push": {"branches": ["main"], "paths": [".github/workflows/lesson-copy.yml"]},
            "workflow_dispatch": None})

    def test_least_permission_shared_queue_and_one_approval(self):
        self.assertEqual(self.wf["permissions"], {"contents": "read"})
        self.assertEqual(self.wf["concurrency"], {
            "group": self.db["concurrency"]["group"], "cancel-in-progress": False, "queue": "max"})
        self.assertEqual({k: (v.get("needs"), v.get("environment")) for k, v in self.jobs.items()},
                         {"plan": (None, None), "copy": ("plan", "production-db")})
        for job in self.jobs.values():
            self.assertFalse({"if", "continue-on-error", "uses", "permissions", "strategy", "outputs",
                              "env"} & set(job))
            self.assertFalse([s for s in job["steps"] if "continue-on-error" in s])

    def test_actions_are_pinned_and_no_expression_is_in_a_shell_line(self):
        for job in self.jobs.values():
            for step in job["steps"]:
                self.assertNotIn("${{", step.get("run", ""))
                if "uses" in step:
                    self.assertRegex(step["uses"], r"^actions/[a-z-]+@[0-9a-f]{40}$")
                if "checkout" in step.get("uses", ""):
                    self.assertEqual(step["with"], {"ref": "${{ github.sha }}",
                                                    "persist-credentials": False})

    def test_order_secrets_and_the_firewall_always_closes(self):
        script, wall = "python3 db/ops/lesson_copy.py ", "python3 db/ops/do_firewall.py "
        self.assertEqual([s["run"] for s in self.jobs["plan"]["steps"] if "run" in s],
                         [script + "check"])
        runs = [s for s in self.steps if "run" in s]
        self.assertIn("--require-hashes --only-binary :all: -r db/ops/lesson-copy-requirements.txt",
                      runs[0]["run"])
        self.assertEqual([s["run"] for s in runs[1:]],
                         [script + "check", wall + "open", script + "copy", wall + "close"])
        self.assertEqual([s.get("if") for s in runs], [None, None, None, None, "always()"])
        self.assertEqual([re.findall(r"secrets\.(\w+)", json.dumps(s)) for s in runs],
                         [[], [], ["DIGITALOCEAN_TOKEN"], ["DATABASE_URL"], ["DIGITALOCEAN_TOKEN"]])
        self.assertEqual(json.dumps(self.wf).count("secrets."), 3)

    def test_only_the_encrypted_file_is_uploaded_for_one_day(self):
        uploads = [s for j in self.jobs.values() for s in j["steps"] if "upload" in s.get("uses", "")]
        self.assertEqual(uploads, [self.steps[-1]])
        self.assertEqual(uploads[0]["if"], "${{ !cancelled() && steps.copy.outcome == 'success' }}")
        self.assertEqual(next(s for s in self.steps if s.get("id") == "copy")["run"],
                         "python3 db/ops/lesson_copy.py copy")
        self.assertEqual(uploads[0]["with"], {
            "name": "carsi-lesson-copy-${{ github.run_id }}-${{ github.run_attempt }}",
            "path": "${{ runner.temp }}/" + lc.OUTPUT, "if-no-files-found": "error",
            "retention-days": 1})

    def test_the_committed_key_is_the_one_in_the_workflow(self):
        pem = lc.recipient(self.wf["env"]["RECIPIENT_SHA256"])
        lc.encrypt(b"made-up text" * 100, pem)
        self.assertNotIn("PRIVATE", pathlib.Path(lc.RECIPIENT).read_text())


if __name__ == "__main__":
    unittest.main()
