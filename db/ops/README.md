# db/ops — reviewed SQL for the production database

The production database is DigitalOcean managed Postgres `carsi-db`. Files here run against it
through the **DB ops** workflow (`.github/workflows/db-ops.yml`), so nobody pastes the database
password into a chat, a terminal history or an agent session. The workflow reads it from the
`DATABASE_URL` GitHub Actions secret.

| Folder   | What may go here                       | How it runs                                                                                                                                                         |
| -------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read/`  | Plain queries over allowlisted tables. | Only from `main`, after `db/ops/check-read-sql.py` passes, in a `READ ONLY` transaction (`db/ops/run-read.py`), after a person approves the run in `production-db`. |
| `write/` | Statements that change data.           | Only from `main`, in one transaction (`db/ops/run-write.py`), after a person approves the run in `production-db`.                                                   |

**This repository is public, and so are its Actions logs.** A `read/` query may return only
course, quiz and catalogue metadata or counts. It must never select learner names, emails,
passwords, payment ids or tokens, nor quiz questions or answers. Three controls protect this, in
order of strength:

1. **Provenance (enforced).** The workflow runs a file only from `main`, so every query has passed
   a reviewed PR. SQL written on a side branch never reaches the database.
2. **Least privilege (recommended, founder/ops to set up).** Add a `DATABASE_URL_READONLY` secret
   for a Postgres role with `SELECT` on course and quiz tables only, and none on `lms_users` or other
   learner tables. When it is set, read files connect as that role, so even a query that slipped
   through review cannot read learner data.
3. **Table allowlist and statement check (enforced).** `db/ops/check-read-sql.py` is a single-pass
   SQL lexer that runs before any connection. A `read/` file may only contain plain queries
   (`SELECT`/`WITH`/`VALUES`) over the tables on its `ALLOWED_TABLES` list. Every other table
   named in `prisma/schema.prisma` and every `pg_*` catalog name is refused, as are learner ids, quiz
   content (question text, options, answers), a bare `*` or `alias.*`, any function not on its
   `FUNCTIONS` allowlist (so no serialiser such as `table_to_xml_and_xmlschema` or `row_to_json`),
   any column not on its `ALLOWED_COLUMNS` allowlist (so `checkpoint` JSON and lesson bodies cannot be read), a FROM/JOIN source that is not an allowed table, CTE or subquery, comma joins, a whole-row
   reference (`SELECT e FROM lms_enrollments e`, `e::text`), `&` (escaped names), writes,
   `TABLE`, `SET`/`COMMIT`/`DO`, and backslash commands. Regression cases for every bypass found in review are in
   `db/ops/test_check_read_sql.py`; they run on every DB ops run.
4. **No psql, and a person approves every run.** `run-read.py` and `run-write.py` (psycopg) send
   the SQL text only, so psql meta-commands cannot run. Every run, read or write, waits for approval
   in `production-db`, where the approver sees which file is about to run.

**Loading a course** is a separate job, **Course load** (`.github/workflows/course-load.yml`, run by
`db/ops/course_load.py`): see `docs/runbooks/course-go-live.md`. It uses the same `production-db`
approvals, firewall step and queue as DB ops.

**The private lesson copy** (`.github/workflows/lesson-copy.yml`, GP-853) is the only job here that
hands lesson text to anyone. It copies 17 named courses for the IICRC applications, reads only, and
follows these rules instead of the `read/` ones:

- The text stays in memory. The only file written is already encrypted with the public key in
  `lesson-copy-recipient.pem`; the private half is in the Mac mini's Keychain. The workflow names the
  key's SHA-256, so a swapped key stops the job.
- The log shows course slugs, counts and fixed sentences, also when it fails.
- Quiz questions and answers are counted, never read. An email address or a personal or office phone
  number in any lesson stops the run before encryption. Public service lines (13, 1300, 1800, 0800, 0508) do not.
- Merging a change to that workflow file starts a run, which waits for approval like any other.
  Every run and re-run needs its own approval. The encrypted file is kept for one day.
- On the Mac mini, `python3 db/ops/lesson_copy_open.py collect <folder>` downloads and opens it, and
  refuses a folder inside any git checkout. `check_no_lesson_copy.py` fails CI if a copy is committed.

**Run one:** Actions → DB ops → Run workflow → pick the file path (e.g. `db/ops/read/04-water-go-live-preflight.sql`).
The same files also work pasted into TablePlus.

## Trusted sources (DigitalOcean database firewall)

carsi-db accepts connections only from its **Trusted sources** list. GitHub-hosted runners get a
new public address on every run, so each read or write job:

1. adds its own IPv4 address to carsi-db's Trusted sources (`db/ops/do_firewall.py open`),
2. runs the file, retrying the connection for about a minute while the rule takes effect,
3. removes exactly that address again in an always-run step (`do_firewall.py close`), even when
   the run fails or is cancelled.

Every other Trusted source (the app, your office, TablePlus) is sent back unchanged: the API
replaces the whole list, and `db/ops/test_do_firewall.py` proves only the runner's rule moves.
No rule value other than the runner's own address is printed.

**One-time setup (founder or ops):** in DigitalOcean, API → Tokens → Generate New Token, with
custom scopes **database: read** and **database: update** (or full access with an expiry). Save
it in GitHub → Settings → Environments → **production-db** → Environment secrets as
`DIGITALOCEAN_TOKEN`. Without it, the job stops with a named error before connecting.
