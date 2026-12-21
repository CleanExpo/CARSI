# Summary for Phill: CARSI full journey audit, round 1 (21/12/2026, lane B added 23:xx)

- **LIVE AND PROVEN: 0 of 10** (baseline 0 of 4). `signoff_gate.py exit 1` on `coverage-matrix.json` (production 96b3afa0):
  RESULT NOT PROVEN. Same exit 1 from the skills-library #474 gate and from the newer per-device gate (work-queue 41fb455).
- **What worked:** the second tester (Cursor, model grok-4.7-high, not Claude) ran blind on the live site at 96b3afa0 and
  agreed with the first on all four money entry points: course catalogue to enrol button, pricing to membership enrol,
  login refusing an empty form, every home page link. Both passed on desktop, tablet and mobile. The first tester
  re-ran everything 3 times on the same commit with no retries, and got the same result each time.
- **New problems Cursor found (both testers confirmed, 3 of 3 runs):**
  - The thank-you pages for subscriptions, Owner Circle, the CCW roadshow and CCW training say "payment received" or
    "you are booked" to anyone who opens the address, even with no payment (LB-D2, P2). No access is given; the wording
    is wrong and could confuse a customer or support.
  - A course "payment successful" page says the same after the server refuses the check (LB-D3, P2).
  - `/membership` is a "page not found" (LB-D1, P3). Nothing on the site links to it; the real pages are
    `/membership/enrol` and `/subscribe`.
- **Why none is proven yet:** the round-1 journeys stop before any data is saved (no checkout, sign-up or email on
  production), so no handoff is traced; three new journeys still need the first tester's spec; three defects are open.
- **Biggest remaining risk:** the paid path (enrol, pay, receipt, course access) has never been walked end to end by
  two testers. Round 2 (queue job 36) does that with the learner and admin accounts and Stripe test mode Phill approved.
- **Tooling:** the Cursor trust stop (UNI-4165) is fixed by the work-queue copy of `cursor_verify.sh` (job 00-07g),
  which passes `--trust` for its own worktree only. skills-library #474 still has the old script.
