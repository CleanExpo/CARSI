"""Copy the lesson text of 17 named courses from the live site, encrypted, for one person (GP-853).

Called only by .github/workflows/lesson-copy.yml:

  check   no secret. On main, the committed public key is the one named in the workflow, and a
          made-up text can be encrypted with it.
  copy    database login. One read-only SELECT, checked, then encrypted to one file.

This repository, its logs and its artifacts are PUBLIC and the lessons are paid content. So:
  - the text stays in memory. The only file written is already encrypted, and it is written last;
  - the log gets course slugs, numbers and the fixed sentences in REASONS, nothing else. main()
    catches everything and prints the exception's type name only, because a database message can
    hold a login or a lesson;
  - quiz questions and answers are never selected, only counted.

Encryption is standard CMS (openssl cms): a new AES-256-GCM key for each file, wrapped with the
RSA public key in lesson-copy-recipient.pem. The private half is in the Mac mini's Keychain.
lesson_copy_open.py opens the file there.
"""
import hashlib
import html
import json
import logging
import os
import re
import ssl
import subprocess
import sys
import tempfile
import unicodedata
from urllib.parse import unquote

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import dburl  # noqa: E402

RECIPIENT = os.path.join(HERE, "lesson-copy-recipient.pem")
OUTPUT = "carsi-lesson-copy.cms"
# check_no_lesson_copy.py looks for this in committed files, so it is never written out in one piece.
MARK = "-".join(["carsi", "live", "lesson", "copy", "v1"])

SLUGS = (
    "air-quality-and-odour-identification-and-deodorisation-essentials",
    "avian-influenza-awareness-restoration-iaq-facilities",
    "documenting-and-reporting-air-quality-improvements",
    "dust-and-particulates-in-indoor-air-control-and-cleaning-strategies",
    "hvac-systems-and-indoor-air-quality-what-every-technician-should-know",
    "introduction-to-drying-educational-and-institutional-sites",
    "introduction-to-drying-health-care-facilities",
    "introduction-to-drying-hospitality-and-lodging-sites",
    "introduction-to-drying-industrial-and-manufacturing-sites",
    "introduction-to-infrared-thermography-for-drying",
    "introduction-to-recovery-of-submerged-items-and-contents",
    "introduction-to-restoration-of-antiques-and-fine-furnishings",
    "introduction-to-ultraviolet-light-and-fluorescence",
    "introduction-to-water-damage-litigation-support",
    "moisture-mould-and-indoor-air-quality-understanding-the-link",
    "using-air-scrubbers-and-afds-to-improve-job-site-air-quality",
    "water-damage-essentials",
)

SELECT = """
SELECT c.slug, jsonb_build_object(
  'slug', c.slug, 'title', c.title, 'status', c.status,
  'duration_hours', c.duration_hours, 'updated_at', c.updated_at,
  'quiz_questions', (SELECT count(*) FROM lms_quiz_questions x
                       JOIN lms_quizzes q ON q.id = x.quiz_id WHERE q.course_id = c.id),
  'modules', coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'order', m.order_index, 'title', m.title,
      'lessons', coalesce((
        SELECT jsonb_agg(jsonb_build_object(
          'order', l.order_index, 'title', l.title, 'type', l.content_type,
          'minutes', l.duration_minutes, 'body', l.content_body) ORDER BY l.order_index, l.id)
        FROM lms_lessons l WHERE l.module_id = m.id), '[]'::jsonb)
      ) ORDER BY m.order_index, m.id)
    FROM lms_modules m WHERE m.course_id = c.id), '[]'::jsonb))
FROM lms_courses c WHERE c.slug = ANY(%s) ORDER BY c.slug
"""

COURSE_KEYS = {"slug", "title", "status", "duration_hours", "updated_at", "quiz_questions",
               "modules"}
MODULE_KEYS = {"order", "title", "lessons"}
LESSON_KEYS = {"order", "title", "type", "minutes", "body"}

REASONS = {
    "usage": "lesson_copy.py was called with an unknown step.",
    "not-main": "This job runs only from main.",
    "wrong-key": "The public key in the repository is not the one named in the workflow.",
    "no-login": "DATABASE_URL is missing or is not a format db/ops/dburl.py understands.",
    "read-failed": "The lessons could not be read from the database.",
    "no-courses": "None of the listed courses was found, so there is nothing to copy.",
    "not-listed": "The database returned a course that is not on the list.",
    "bad-shape": "The result does not have exactly the expected fields.",
    "people-data": "Possible people data (an email address or a phone number) was found. "
                   "Nothing was encrypted or uploaded.",
    "encrypt-failed": "The copy could not be encrypted, so no file was written.",
}


class Stop(Exception):
    """A refusal. `key` picks a fixed sentence; nothing else is ever attached to it."""

    def __init__(self, key):
        super().__init__(key)
        self.key = key


# ---------------------------------------------------------------- encryption

def recipient(expected):
    """The committed public certificate, only if it is the one named in the workflow."""
    try:
        with open(RECIPIENT, encoding="ascii") as f:
            pem = f.read().strip()
        der = ssl.PEM_cert_to_DER_cert(pem)
    except (OSError, ValueError):
        raise Stop("wrong-key") from None
    if not re.fullmatch(r"[0-9a-f]{64}", expected or "") \
            or hashlib.sha256(der).hexdigest() != expected:
        raise Stop("wrong-key")
    return ssl.DER_cert_to_PEM_cert(der)


# "authenticated enveloped data" and AES-256-GCM, as they are written inside a CMS file.
CMS_KIND = bytes.fromhex("2a864886f70d0109100117")
CMS_CIPHER = bytes.fromhex("60864801650304012e")


def encrypt(plain, cert):
    """The encrypted bytes. What openssl returns is checked, not trusted."""
    with tempfile.TemporaryDirectory() as folder:
        path = os.path.join(folder, "recipient.pem")
        with open(path, "w", encoding="ascii") as f:
            f.write(cert)
        try:
            # Not the whole environment: openssl has no use for the database login.
            done = subprocess.run(
                ["openssl", "cms", "-encrypt", "-binary", "-outform", "DER", "-aes-256-gcm",
                 "-recip", path, "-keyopt", "rsa_padding_mode:oaep",
                 "-keyopt", "rsa_oaep_md:sha256"],
                input=plain, capture_output=True, timeout=120, env={"PATH": os.environ["PATH"]})
        except (OSError, subprocess.SubprocessError):
            raise Stop("encrypt-failed") from None
    out = done.stdout
    # About 200 samples from start to end: none of the text may be readable in the result.
    readable = any(plain[i:i + 24] in out for i in range(0, len(plain) - 23, len(plain) // 200 + 1))
    if done.returncode != 0 or len(out) <= len(plain) or CMS_KIND not in out[:64] \
            or CMS_CIPHER not in out[:2048] or readable:
        raise Stop("encrypt-failed")
    return out


# ---------------------------------------------------------------- what came back

def check_shape(course):
    """Exactly the fields SELECT names, at every level, so no other column can ride along."""
    def fields(item, keys, lists=()):
        if not isinstance(item, dict) or set(item) != keys:
            raise Stop("bad-shape")
        for key, value in item.items():
            if isinstance(value, list) != (key in lists) or isinstance(value, dict):
                raise Stop("bad-shape")
    fields(course, COURSE_KEYS, ("modules",))
    for module in course["modules"]:
        fields(module, MODULE_KEYS, ("lessons",))
        for lesson in module["lessons"]:
            fields(lesson, LESSON_KEYS)


# The length limits keep one very long word, such as a picture stored as text, from taking minutes.
EMAIL = re.compile(r"[A-Za-z0-9._%+'-]{1,64}@(?!\d+x\.)(?:[A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,}")
# Personal and office numbers, Australia, New Zealand and any +country number. Numbers starting
# 13, 1300, 1800, 0800 and 0508 are left out on purpose: they are public service lines, never a
# person's own phone, and one of these courses teaches a national disease hotline.
SEP = r"[ .()\-\u2010-\u2015]{0,3}"
SLASH = r"[ .()/\-\u2010-\u2015]{0,3}"  # mobiles only: 07/2024 is a date
PHONE = re.compile(
    r"(?<![A-Za-z0-9])(?<!\d\.)(?!\(?0(?:800|508))(?:"
    r"(?!\+\d{1,3}\.\d{1,2}(?!\d))"                               # not a reading such as +10.5
    rf"(?:\+|00(?=6[14])){SEP}(?!61{SEP}1[38]00)[1-9](?:{SEP}\d){{8,14}}"  # +61 412 345 678, 0061
    rf"|61{SEP}4\d\d{SLASH}\d{{3}}{SLASH}\d{{3}}"                 # 61 412 345 678
    rf"|61{SEP}[2378]{SEP}\d{{4}}{SEP}\d{{4}}"                    # 61 7 3123 4567
    rf"|\(?0[23478]\)?{SEP}\d{{4}}{SEP}\d{{4}}"                   # 07 3123 4567, 0412345678
    rf"|\(?0[45]\d\d\)?{SLASH}\d{{3}}{SLASH}\d{{3}}"              # 0412 345 678, 0412/345/678
    rf"|\(?0[45]\d\d\)?{SEP}\d\d{SEP}\d\d{SEP}\d\d"               # 0412 34 56 78
    rf"|\(?02\d\)?{SEP}\d{{3}}{SEP}\d{{3,5}}"                     # New Zealand mobile
    r"|\(?0[34679]\)?[ -]\d{3}[ -]\d{4}"                          # New Zealand landline
    r")(?![A-Za-z0-9])")
# Written against a number with no space: Ph0412345678, 0412 345 678pm.
LABEL = re.compile(r"(?i)\b(phone|ph|tel|mobile|mob|call|m|p|t)(?=[+(]?\d)|(?<=\d)(?=[ap]m\b)")
INLINE = re.compile(r"<!--.{0,2000}?-->|</?(?:strong|b|em|i|u|span|a|mark|small|font|code)\b[^<>]{0,2000}>"
                    r"|[*`]+", re.I | re.S)
BREAK = re.compile(r"<br\b[^<>]{0,50}>", re.I)
BLOCK = re.compile(r"</?[a-z][^<>]{0,2000}>", re.I)


def people_hits(text):
    text = unicodedata.normalize("NFKC", unquote(html.unescape(text)))
    text = re.sub(r"[\u00ad\u200b-\u200f\u2060\ufeff]", "", text)
    # As stored, which finds an address inside a link, and as a reader sees it, which finds a number
    # with one part in bold. Table cells and paragraphs stay apart.
    seen = BLOCK.sub("\n", BREAK.sub(" ", INLINE.sub("", text)))
    return max(len(EMAIL.findall(t)) + sum(1 for _hit in PHONE.finditer(LABEL.sub(r"\1 ", t)))
               for t in (text, seen))


def course_text(course):
    """Every free-text value in the course."""
    yield from (course["title"], course["status"])
    for module in course["modules"]:
        yield module["title"]
        for lesson in module["lessons"]:
            yield from (lesson["title"], lesson["type"], lesson["body"])


def check_courses(courses):
    """Listed courses only, expected fields only, no people data. Also run on the Mac mini."""
    slugs = [c.get("slug") if isinstance(c, dict) else None for c in courses]
    if not slugs:
        raise Stop("no-courses")
    if any(s not in SLUGS for s in slugs) or len(set(slugs)) != len(slugs):
        raise Stop("not-listed")
    for course in courses:
        check_shape(course)
    hits = {c["slug"]: sum(people_hits(str(t)) for t in course_text(c) if t is not None)
            for c in courses}
    if any(hits.values()):
        for slug, n in hits.items():
            if n:
                print(f"{slug}: {n} possible people-data hit(s)")
        raise Stop("people-data")


def count_line(course):
    lessons = [x for m in course["modules"] for x in m["lessons"]]
    empty = sum(1 for x in lessons if not (x["body"] or "").strip())
    return (f"{course['slug']}: {len(course['modules'])} modules, {len(lessons)} lessons "
            f"({empty} with no text), {int(course['quiz_questions'])} quiz questions")


# ---------------------------------------------------------------- steps

def require_main():
    if os.environ.get("GITHUB_REF") != "refs/heads/main":
        raise Stop("not-main")


def read_courses(url):
    try:
        import psycopg
        with dburl.connect(psycopg, url) as conn:
            conn.read_only = True
            with conn.cursor() as cur:
                cur.execute("SET LOCAL statement_timeout = '60s'")
                rows = cur.execute(SELECT, (list(SLUGS),)).fetchall()
            conn.rollback()
    except Exception:
        raise Stop("read-failed") from None
    if any(slug != (course or {}).get("slug") for slug, course in rows):
        raise Stop("bad-shape")
    return [course for _slug, course in rows]


def step_check():
    require_main()
    encrypt(b"made-up text, not a lesson. " * 200, recipient(os.environ.get("RECIPIENT_SHA256")))
    print(f"The public key is the right one and encryption works. Courses listed: {len(SLUGS)}.")


def step_copy():
    require_main()
    cert = recipient(os.environ.get("RECIPIENT_SHA256"))
    target = os.path.join(os.environ["RUNNER_TEMP"], OUTPUT)
    if os.path.lexists(target):
        os.unlink(target)
    try:
        url = dburl.normalise(os.environ.get("DATABASE_URL", ""))
    except dburl.BadUrl:
        raise Stop("no-login") from None
    courses = read_courses(url)
    check_courses(courses)
    missing = sorted(set(SLUGS) - {c["slug"] for c in courses})
    document = {"kind": MARK, "commit": os.environ.get("GITHUB_SHA"),
                "run": os.environ.get("GITHUB_RUN_ID"), "missing": missing, "courses": courses}
    sealed = encrypt(json.dumps(document, ensure_ascii=False).encode(), cert)
    with open(target + ".new", "wb") as f:
        f.write(sealed)
    os.replace(target + ".new", target)
    for course in courses:
        print(count_line(course))
    for slug in missing:
        print(f"::warning::Not found on the live site: {slug}")
    print(f"Copied and encrypted: {len(courses)} of {len(SLUGS)} courses. Nothing was changed.")


STEPS = {"check": step_check, "copy": step_copy}


def main(argv):
    # The database driver logs warnings that can name the server.
    logging.disable(logging.CRITICAL)
    sys.unraisablehook = lambda *_args: None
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
