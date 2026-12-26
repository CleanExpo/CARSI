"""The Mac mini's half of the private lesson copy (GP-853). See lesson_copy.py.

  python3 lesson_copy_open.py make-key            once: a new key pair. The private half goes
                                                  straight into this Mac's Keychain; the public
                                                  certificate is written beside this file.
  python3 lesson_copy_open.py collect <folder>    download the newest finished copy with gh, then open
  python3 lesson_copy_open.py open <file> <folder>

Nothing here runs on GitHub apart from its tests. The private key is never on a command line, in a
file or on the screen: it travels between the Keychain, this process and openssl through pipes.
The folder must be outside every git checkout, because the lessons are paid content and the CARSI
repository is public. Exit code 3 means there is no finished copy to collect yet.
"""
import base64
import hashlib
import json
import os
import re
import ssl
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lesson_copy as lc  # noqa: E402

REPO = "CleanExpo/CARSI"
KEYCHAIN_ITEM = ("carsi-lesson-copy", "gp-853")  # service, account
SECURITY = "/usr/bin/security"
SUFFIX = ".live-copy.json"  # check_no_lesson_copy.py refuses a committed file with this ending


class Refused(Exception):
    pass


def quiet(args, stdin=None, timeout=300):
    """Run a command. Its error text is never repeated: it could quote what was being read."""
    done = subprocess.run(args, input=stdin, capture_output=True, timeout=timeout)
    return done.returncode, done.stdout


def private_key():
    code, out = quiet([SECURITY, "find-generic-password", "-s", KEYCHAIN_ITEM[0],
                       "-a", KEYCHAIN_ITEM[1], "-w"])
    if code != 0:
        raise Refused("The private key is not in this Mac's Keychain.")
    return base64.b64decode(out.strip())


def make_key():
    if quiet([SECURITY, "find-generic-password", "-s", KEYCHAIN_ITEM[0],
              "-a", KEYCHAIN_ITEM[1]])[0] == 0 or os.path.exists(lc.RECIPIENT):
        raise Refused("There is a key already. Nothing was changed.")
    code, key = quiet(["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt",
                       "rsa_keygen_bits:3072"])
    if code != 0:
        raise Refused("openssl could not make a key.")
    code, cert = quiet(["openssl", "req", "-x509", "-new", "-key", "/dev/stdin", "-sha256",
                        "-days", "365", "-subj", "/CN=carsi-lesson-copy-gp-853"], stdin=key)
    if code != 0:
        raise Refused("openssl could not make the public certificate.")
    line = (f"add-generic-password -s {KEYCHAIN_ITEM[0]} -a {KEYCHAIN_ITEM[1]} "
            f"-w {base64.b64encode(key).decode()}\n")
    if quiet([SECURITY, "-i"], stdin=line.encode())[0] != 0 or private_key() != key:
        raise Refused("The private key could not be saved in the Keychain and read back.")
    with open(lc.RECIPIENT, "wb") as f:
        f.write(cert)
    print("Public certificate written. Its SHA-256, for RECIPIENT_SHA256 in the workflow:")
    print(hashlib.sha256(ssl.PEM_cert_to_DER_cert(cert.decode().strip())).hexdigest())


def safe_folder(folder):
    """An empty or new folder that no git checkout contains, for this user only."""
    folder = os.path.realpath(os.path.expanduser(folder))
    at = folder
    while True:
        if os.path.lexists(os.path.join(at, ".git")):
            raise Refused("That folder is inside a git checkout. Choose one that is not.")
        if at == os.path.dirname(at):
            break
        at = os.path.dirname(at)
    if os.path.isdir(folder) and os.listdir(folder):
        raise Refused("That folder already holds files. Nothing was changed.")
    os.makedirs(folder, mode=0o700, exist_ok=True)
    os.chmod(folder, 0o700)
    return folder


def decrypt(path, key):
    code, plain = quiet(["openssl", "cms", "-decrypt", "-binary", "-inform", "DER", "-in", path,
                         "-inkey", "/dev/stdin"], stdin=key)
    if code != 0 or not plain:
        raise Refused("The file could not be opened with this Mac's key.")
    return plain


def open_copy(path, folder, key=None):
    document = json.loads(decrypt(path, key or private_key()))
    if document.get("kind") != lc.MARK:
        raise Refused("That file is not a lesson copy.")
    courses = document["courses"]
    lc.check_courses(courses)  # the runner's own checks, again
    folder = safe_folder(folder)
    manifest = {"kind": lc.MARK, "run": document.get("run"), "commit": document.get("commit"),
                "missing": sorted(set(lc.SLUGS) - {c["slug"] for c in courses}), "files": {}}
    for course in courses:
        body = json.dumps({"kind": lc.MARK, **course}, ensure_ascii=False, indent=1).encode()
        manifest["files"][course["slug"] + SUFFIX] = hashlib.sha256(body).hexdigest()
        write_private(os.path.join(folder, course["slug"] + SUFFIX), body)
        print(lc.count_line(course))
    # Written last: a folder with no MANIFEST is an unfinished copy.
    write_private(os.path.join(folder, "MANIFEST" + SUFFIX), json.dumps(manifest, indent=1).encode())
    print(f"Opened {len(courses)} of {len(lc.SLUGS)} courses.")
    for slug in manifest["missing"]:
        print(f"MISSING: {slug}")


def write_private(path, body):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
        f.write(body)


# Finished runs on main that this repository started itself, never a fork's pull request. A run that
# is red only because the firewall clean-up failed still has its file, so the result is not asked.
NEWEST = ('[.workflow_runs[] | select(.event == "push" or .event == "workflow_dispatch")][0] '
          '// empty | "\\(.id) \\(.run_attempt)"')


def collect(folder):
    code, out = quiet(["gh", "api", f"repos/{REPO}/actions/workflows/lesson-copy.yml/runs"
                       "?branch=main&status=completed&per_page=20", "--jq", NEWEST])
    if code != 0:
        raise Refused("GitHub did not answer, or the workflow is not on main yet.")
    found = re.fullmatch(r"(\d+) (\d+)", out.decode().strip())
    if not found:
        print("No finished copy to collect yet.")
        return 3
    name = f"carsi-lesson-copy-{found[1]}-{found[2]}"
    with tempfile.TemporaryDirectory() as temp:
        if quiet(["gh", "run", "download", found[1], "--repo", REPO, "--name", name,
                  "--dir", temp])[0] != 0:
            raise Refused(f"Run {found[1]} finished, but there is no file to download. Either the "
                          "run stopped before the upload, or its one day is over. A new approved "
                          "run is needed.")
        open_copy(os.path.join(temp, lc.OUTPUT), folder)
    return 0


def main(argv):
    try:
        if argv[1:] == ["make-key"]:
            make_key()
        elif len(argv) == 3 and argv[1] == "collect":
            return collect(argv[2])
        elif len(argv) == 4 and argv[1] == "open":
            open_copy(argv[2], argv[3])
        else:
            print("usage: lesson_copy_open.py make-key | collect <folder> | open <file> <folder>")
            return 2
        return 0
    except Refused as e:
        print(f"REFUSED: {e}")
    except lc.Stop as e:
        print(f"REFUSED: {lc.REASONS[e.key]}")
    except Exception as e:  # the type only: a message could quote a lesson
        print(f"REFUSED: unexpected {type(e).__name__}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
