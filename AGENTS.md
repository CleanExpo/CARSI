# CARSI agent rules (Codex entry point)

Codex reads this file automatically. The rule files live in `docs/agents/`. Read and follow both
before any work in this repo. Keep these references; `scripts/check-agent-doc-entrypoints.test.mjs`
fails CI if they break (GP-680).

Guardrails, commands, layout and gates: read `.claude/CLAUDE.md` first. It is the Claude Code entry point,
and its guardrails bind every agent in this repo.

Licence, course production and IICRC terminology rules:
@docs/agents/CLAUDE.md

Premium Visual & Motion Standard, verification gate and compound loop:
@docs/agents/AGENTS.md

Product engineering skills (specialised workflows — not always-on):
read `.agents/skills/README.md` when a task needs a CARSI product, frontend, learning, customer, backend,
quality or growth skill, and before every commit (`carsi-git-commit-engineering`).

Skill system completion receipt:
read `.agents/SKILLS-COMPLETE.md` when checking or changing the skill system (`npm run verify:agent-skills`).

Founder rulings of 14/12/2026 (S500 edition, CEC hours, renewals, OH&S manual, toolbox meetings): see the
"Founder rulings, 14/12/2026" section of `docs/agents/CLAUDE.md`.

## Merges are Phill's only (ruled 23/11/2026)

Agents never run `gh pr ready` (except `gh pr ready --undo`, back to draft) or `gh pr merge`
on this repository, by any route (GitHub API, a script, auto-merge). Only Phill readies and
merges CARSI PRs: open a draft and leave it. `.claude/hooks/founder-merge-only.mjs` refuses
both commands in every Claude Code session that loads this checkout, including cloud sessions.
