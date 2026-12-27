# CARSI agent rules (Claude Code entry point)

## Guardrails (every session)

- **Never spend money.** No purchases, upgrades, paid credits or metered API usage.
- **Never touch production without the gate.** A merge to `main` deploys the live site to DigitalOcean
  (`.github/workflows/deploy-production.yml`). The live site, its database, learner records and Stripe change
  only through a reviewed pull request that Phill merges; never write to them directly.
- **Merges and secrets are Phill's.** Merges: see the section below. Never print, create, rotate or commit a
  secret; keys come from the environment.
- **Australian and New Zealand by default:** Australian English, AUD, metric units, DD/MM/YYYY, AEST/AEDT;
  state the New Zealand position where it differs.
- **Licence-critical rules bind every session:** IICRC CEC terminology and IICRC standards IP in
  `docs/agents/CLAUDE.md` (imported below). Breaking them can cost CARSI its licence to sell courses.
- Review lane: use whichever independent reviewer the release gate currently accepts; the founder's newest
  instruction in the session wins.

Start every task with `/spm`; it picks skills from the skills library index. Don't load skills that aren't needed.

## Merges are Phill's only (ruled 23/11/2026)

Agents never run `gh pr ready` (except `gh pr ready --undo`, back to draft) or `gh pr merge`
on this repository, by any route (GitHub API, a script, auto-merge). Only Phill readies and
merges CARSI PRs: open a draft and leave it. `.claude/hooks/founder-merge-only.mjs` refuses
both commands in every Claude Code session that loads this checkout, including cloud sessions.

## A merge is not finished until it is live (Phill, 25/12/2026)

#1545 was merged but never went live: the DigitalOcean key had expired or been revoked, and #1544
then could not merge because #1545 touched the same files. So, every time:

- **Before asking Phill to merge:** checks green on the newest commit, `mergeable_state` is `clean`, and
  the last "Deploy Production" run did not fail on the key. If several PRs wait, check them against each
  other, give one order, and say which will need a refresh after the one before it.
- **After he merges:** follow "Deploy Production" to the end, then confirm `/api/health` reports the
  merged commit. Merged is not live. Then bring every other open PR of yours up to date with `main`.
- **Pushing any branch can open a ready-to-merge PR by itself.** Open your own draft straight away, or
  close the stray one.
- **When a release fails:** read the log to the first real error before naming a cause or retrying.

## Rule files

The rule files live in `docs/agents/`. Claude Code only auto-loads this file, so it imports them.
Keep these imports; `scripts/check-agent-doc-entrypoints.test.mjs` fails CI if they break (GP-680).

Licence, course production and IICRC terminology rules:
@../docs/agents/CLAUDE.md

Premium Visual & Motion Standard, verification gate and compound loop:
@../docs/agents/AGENTS.md

Product engineering skills (specialised workflows — not always-on):
read `.agents/skills/README.md` when a task needs a CARSI product, frontend, learning, customer, backend,
quality or growth skill, and before every commit (`carsi-git-commit-engineering`).

## The repo

CARSI (`CleanExpo/CARSI`) is the online training LMS for restoration professionals: Next.js 16, React 19,
Prisma 7 on Postgres, Stripe, Tailwind 4. Node 22.x, npm.

| Task                                           | Command                                                        |
| ---------------------------------------------- | -------------------------------------------------------------- |
| Install                                        | `npm ci` (postinstall runs `prisma generate`)                  |
| Run locally                                    | `npm run dev`                                                  |
| Build                                          | `npm run build`                                                |
| Type-check (mandatory before any pass is Done) | `npm run type-check`                                           |
| Lint                                           | `npm run lint`                                                 |
| Unit tests                                     | `npm run test:unit` (Vitest, `config/vitest.config.ts`)        |
| End-to-end                                     | `npm run test:e2e` (Playwright, `config/playwright.config.ts`) |

Where things live: `app/` routes (`(public)`, `(dashboard)`, `(admin)`, `api/`), `src/lib/` logic
(`src/lib/iicrc/` approved wording), `prisma/` schema and migrations, `data/seed/` catalogue and
`cec-approvals.json`, `data/courses/` course content, `scripts/` guards and tooling, `docs/governance/`
GOAL, DECISIONS, BACKLOG and ENGINE, `.claude/skills/` and `.agents/skills/` repo skills.

Gates: `.github/workflows/ci.yml` runs lint, type-check, unit tests, build and the content guards
(`check:iicrc-terminology`, `check:iicrc-compliance`, `check:cec`, `check:cec-course-brand`,
`check:standards-claims`, `check:au-english`, `test:agent-doc-paths`). Never weaken a guard. Customer pages also
pass `npm run quality:sda-gate` (non-zero = HOLD).
