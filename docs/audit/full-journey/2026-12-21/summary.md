# Summary for Phill: CARSI full journey audit, round 1 (21/12/2026)

- **LIVE AND PROVEN: 0 of 4** (baseline 0, now 0). `scripts/signoff_gate.py exit 1` on `coverage-matrix.json`: RESULT NOT PROVEN.
- **What did work:** the four public money entry points (course catalogue to enrol button, pricing to membership enrol,
  login refusing an empty form, every link on the home page) passed on the live site at desktop, tablet and mobile,
  12 of 12, on the commit production reports (465ca6b7). The test harness was seen to fail on a planted broken page.
- **Why none is proven yet:**
  - Cursor (the second, independent tester) could not start: its runner stops at a "trust this folder" prompt when
    run unattended. Adding the override was blocked as a safety decision that belongs to you (UNI-4165).
  - Nothing past the page was traced (database, Stripe, email): that needs test accounts, and none are listed yet.
- **Defects found:** 0 in the app this round. 2 in the audit tooling: the Cursor runner trust prompt and a dead path in
  the Cursor rule (UNI-4165); the sign-off gate trusts a tester's own PASS without reading the report (UNI-4157).
- **Needs your GO (one line each in PHILL.md):** name the CARSI test accounts (and allow Stripe test mode), and trust
  the audit folder in Cursor once on the Mac Mini.
- **Biggest remaining risk:** the paid path (enrol, pay, receipt, course access) has never been walked end to end by
  two testers on the live site.
- **Next round:** lane B pass on the same journeys, then the signed-in and paid journeys once test accounts exist.
