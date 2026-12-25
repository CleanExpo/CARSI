# Coverage matrix, CARSI, round 1 (21/12/2026)

Production https://carsi.com.au at 96b3afa0 (from `/api/health` `build.commit`, read before and after the lane B run).
Lane A first ran J01-J04 on 465ca6b7 at 06:40; production moved to 96b3afa0 before lane B, so lane A re-ran every spec
3 times on 96b3afa0 (retries 0). Machine-readable twin: `coverage-matrix.json`. All round-1 journeys are anonymous and
read-only: no sign-up, checkout session, purchase or message.

| ID | Journey / feature | Role | Devices D/T/M | Lane A (Claude) | Lane B (Cursor, grok-4.7-high) | Connected (data traced to) | Regression test | Seen to fail | Status |
|---|---|---|---|---|---|---|---|---|---|
| J01 | Catalogue to a course's enrol call to action | anonymous | ✓/✓/✓ | PASS 3/3 on 96b3afa0 | PASS | not traced (checkout would write to production) | j01-j04-revenue-entry.spec.ts | harness seen red 21/12 06:39 (planted page) | PARTIAL: handoff to checkout not traced |
| J02 | Pricing to membership enrol | anonymous | ✓/✓/✓ | PASS 3/3 | PASS | page navigation only | same spec | as above | PARTIAL: handoff not traced |
| J03 | Login refuses an empty submit | anonymous | ✓/✓/✓ | PASS 3/3 | PASS (note: no inline error shown) | none | same spec | as above | PARTIAL: no data handoff |
| J04 | Home page links all resolve | anonymous | ✓/✓/✓ | PASS 3/3 | PASS | none | same spec | as above | PARTIAL: no data handoff |
| J05 | `/membership` landing URL (new, lane B) | anonymous | ✓/✓/✓ | FAIL 3/3 | FAIL: 404 | none | j05-membership-landing.spec.ts | fails on production | DEFECT LB-D1 (P3: no internal link points to it) |
| J06 | Success pages opened without a Stripe session_id (new, lane B) | anonymous | ✓/✓/✓ | FAIL 3/3 (4 pages) | FAIL: pages say payment or booking succeeded | none | j06-unpaid-success-pages.spec.ts | fails on production | DEFECT LB-D2 (P2) |
| J07 | Course enrol page, stops before Continue to pay (new, lane B) | anonymous | ✓/✓/✓ | not run (no spec yet) | PASS | not traced | none | no | PARTIAL: lane A not run |
| J08 | Password recovery pages, no email sent (new, lane B) | anonymous | ✓/✓/✓ | not run (no spec yet) | PASS | none | none | no | PARTIAL: lane A not run |
| J09 | Register page refuses an empty submit, no sign-up (new, lane B) | anonymous | ✓/✓/✓ | not run (no spec yet) | PASS | none | none | no | PARTIAL: lane A not run |
| J10 | Course payment-success opened without a session_id (new, lane B) | anonymous | ✓/✓/✓ | FAIL 3/3 | FAIL: heading "Payment successful" after confirm returns 401 | none | j10-payment-success-no-session.spec.ts | fails on production | DEFECT LB-D3 (P2) |

Disagreements: none. Lanes A and B agree on every row both ran (J01-J04 PASS; J05, J06, J10 FAIL in 3 of 3 runs).
Lane B was blind: it received `inventory.md`, `journeys.md`, the specs and this matrix with the lane A, status, regression
and prod-check columns removed, in a separate worktree at 96b3afa0 (`evidence/lane-b/`).

Not yet in the matrix (UNVERIFIED): login with a real account, paid enrolment through Stripe test mode, receipt email,
course access and progress, membership purchase and renewal, certificates and CEC submission, admin views. Round 2
(queue job 36, accounts approved by Phill 21/12 19:26).
