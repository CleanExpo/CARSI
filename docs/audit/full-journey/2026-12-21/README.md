# Full journey audit, CARSI, round 1 (21/12/2026)

Skill: `full-journey-audit` (skills-library #474, canonical source claude-memory-phillmcgurk work-queue 515fd3f).
Linear: UNI-4148. Run by the Mac Mini queue job.

## Step 0 (ten-x ratchet)
1. **Metric:** journeys LIVE AND PROVEN / journeys found.
2. **Baseline:** 0 of 4 round-1 journeys LIVE AND PROVEN before this run (no journey had two lanes, a production
   check and a regression test seen to fail). The existing CI E2E suite (`npm run test:e2e`) was not re-run locally;
   GitHub runs it on every PR.
3. **10x target:** every revenue journey (catalogue, enrol, pay, receipt, course access, membership) LIVE AND PROVEN,
   and customer-found defects cut to a tenth.
4. **Gate 1 checks:** `e2e/journeys` specs at three viewports with retries 0 (seen red on a planted missing page,
   21/12 06:39), `scripts/signoff_gate.py` on `coverage-matrix.json`, and the repo's own CI on the PR.
5. **Budget:** 1 round this run, inside a 180-minute job; subscription accounts only; production read-only.

## Production under test
- URL: https://carsi.com.au
- Commit: 465ca6b74a16da43aa2603b343c836d1c138f112, read from `https://carsi.com.au/api/health` (`build.commit`,
  source `CARSI_BUILD_SHA`) at 21/12 06:31 AEST. Same as `origin/main`.

## Run log
- 06:2x inventory.py on 465ca6b7: 189 pages, 209 API routes, 72 forms, 130 buttons, 120 placeholder leads, 35 pages
  nothing links to, 8 integrations.
- 06:37 lane A (Claude Code, Opus 5.5): 12 of 12 passed (J01 to J04 at desktop, tablet, mobile) on production.
- 06:39 control: a planted journey to a missing page failed (exit 1), so the harness can go red.
- 06:40 lane A re-run to restore evidence: 12 of 12 passed. J04 tablet has a trace but no screenshot.
- 06:44 lane B (Cursor, model `grok-4.7-high`) started blind with `scripts/cursor_verify.sh`.

## Limits of this round
- Anonymous, read-only journeys only. Nothing that creates an account, a checkout session, a payment or a message was
  run, because `docs/audit/test-accounts.md` does not exist and production writes need approved test accounts.
- Data handoffs past the page (database rows, Stripe, email, PDF) were not traced.

## Evidence location
- `evidence/lane-a/results.json`: the Playwright JSON report (committed).
- Screenshots (11) are in `evidence/lane-a/screenshots/` on the Mac Mini worktree only, because this repo ignores
  `*.png`. Raw traces: `~/session-handoffs/work/fja-carsi/pw/evidence/lane-a/artifacts` on the Mac Mini.
- `evidence/lane-b/attempt-1-workspace-trust.txt`: the lane B start that stopped at the trust prompt.

## Lane B (added 21/12/2026, late evening)
- Run by `cursor_verify.sh` from the work-queue copy (job 00-07g: `--trust --workspace` for its own worktree only, Phill
  21/12 19:26, DECISIONS section 21 item 4), `CURSOR_MODEL=grok-4.7-high`, in a separate detached worktree at production
  96b3afa0 holding only `inventory.md`, `journeys.md`, the specs and a blind matrix (lane A verdict, evidence and status
  removed; not committed). Output: `evidence/lane-b/` (`verdict.json`, `cursor-run.json`, `results.json`, screenshots
  as small JPEGs). Traces over 1 MB stay on the Mini SSD, listed with sha256 under `evidence_local_only` in the matrix.
- Lane A re-ran every spec 3 times on 96b3afa0 with retries 0: `evidence/lane-a-96b3afa0/run1-3.txt`, identical results.
- `inventory.md` was made on 465ca6b7; no page, route or layout file under `app/` changed between 465ca6b7 and 96b3afa0.
