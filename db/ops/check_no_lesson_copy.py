"""Fail if a private lesson copy is ever committed: python3 db/ops/check_no_lesson_copy.py [repo]

This repository is public and the live lessons are paid content (GP-853). The copy belongs in a
folder outside every checkout. This looks at every tracked file for:
  - the names the copy's files have (*.live-copy.json, a live-copy/ folder, live-lesson-copy*, live-copy.zip);
  - any encrypted copy (*.cms);
  - the marker that lesson_copy.py and lesson_copy_open.py write into every copy, whatever the name.
Limits: lesson text pasted by hand into another file carries no marker and is not found here, and
only the files as they are now are read, not a copy committed and removed again earlier.
"""
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lesson_copy import MARK  # noqa: E402

NAME = re.compile(r"(\.live-copy\.json|\.cms)$|(^|/)live-copy/|(^|/)live-lesson-copy[^/]*$"
                  r"|(^|/)live-copy[^/]*\.(zip|tar|gz|tgz|7z|csv|txt)$", re.I)


def git(repo, *args, ok=(0,)):
    done = subprocess.run(["git", "-C", repo, *args], capture_output=True)
    if done.returncode not in ok:
        sys.exit("FAIL: git could not list the committed files, so nothing was checked.")
    return {p.decode("utf-8", "replace") for p in done.stdout.split(b"\0") if p}


def main(repo):
    tracked = git(repo, "ls-files", "-z")
    if not tracked:
        sys.exit("FAIL: no committed files were found, so nothing was checked.")
    bad = {p for p in tracked if NAME.search(p)}
    # git grep answers 1 when there is no match. --cached reads what is committed or staged.
    bad |= git(repo, "grep", "--cached", "-a", "-l", "-z", "-F", "-e", MARK, ok=(0, 1))
    for path in sorted(bad):
        print(f"::error::A private lesson copy must never be committed: {path!r}")
    if bad:
        return 1
    print(f"No lesson copy among {len(tracked)} committed files.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(HERE))))
