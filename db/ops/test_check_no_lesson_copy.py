"""Tests for check_no_lesson_copy.py, on a throwaway repository: python3 db/ops/test_check_no_lesson_copy.py"""
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.dont_write_bytecode = True
HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lesson_copy as lc  # noqa: E402


class Check(unittest.TestCase):
    def setUp(self):
        self.repo = pathlib.Path(tempfile.mkdtemp(prefix="no-lesson-copy-"))
        self.addCleanup(shutil.rmtree, self.repo, True)
        self.git("init", "-q")
        self.add("README.md", b"hello\n")

    def git(self, *args):
        subprocess.run(["git", "-C", str(self.repo), *args], check=True, capture_output=True)

    def add(self, name, data):
        path = self.repo / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        self.git("add", "-A", "-f")

    def check(self, repo=None):
        done = subprocess.run([sys.executable, str(HERE / "check_no_lesson_copy.py"),
                               str(repo or self.repo)], capture_output=True, text=True)
        self.log = done.stdout + done.stderr
        return done.returncode

    def test_clean_repository_passes(self):
        self.assertEqual(self.check(), 0, self.log)

    def test_every_kind_of_copy_is_refused(self):
        marked = json.dumps({"kind": lc.MARK, "body": "made up"}).encode()
        for name, data in (("docs/water.live-copy.json", b"{}"), ("a/live-copy/x.txt", b"x"),
                           ("live-lesson-copy.csv", b"x"),
                           ("a/live-copy-2712.zip", b"x"), ("live-copy.tar.gz", b"x"),
                           ("x/carsi-lesson-copy.cms", b"\x30\x83"),
                           ("docs/renamed.txt", marked), ("binary.dat", b"\0\xff" + marked),
                           ("sp ace\n.txt", marked)):
            with self.subTest(name):
                self.add(name, data)
                self.assertEqual(self.check(), 1, self.log)
                self.assertNotIn("made up", self.log)
                (self.repo / name).unlink()
                self.git("add", "-A")
                self.assertEqual(self.check(), 0, self.log)

    def test_never_passes_when_it_could_not_look(self):
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(self.check(folder), 1)
            subprocess.run(["git", "-C", folder, "init", "-q"], check=True)
            self.assertEqual(self.check(folder), 1, "no files at all")


if __name__ == "__main__":
    unittest.main()
