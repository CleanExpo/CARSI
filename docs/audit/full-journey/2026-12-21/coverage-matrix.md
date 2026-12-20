# Coverage matrix, CARSI, round 1 (21/12/2026)

Production https://carsi.com.au at 465ca6b7 (from `/api/health`). Machine-readable twin: `coverage-matrix.json`.

| ID | Journey / feature | Role | Steps (short) | Expected result | Devices D/T/M | Lane A (Claude) | Lane B (Cursor/Codex) | Connected (data traced to) | Persists | Regression test | Seen to fail | Prod check | Linear | Status |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| J01 | Catalogue to a course's enrol call to action | anonymous | `/` → `/courses` → course → enrol CTA → refresh | CTA visible, page survives refresh, no console errors | ✓/✓/✓ | PASS (evidence/lane-a) | not run (UNI-4165) | not traced (checkout would write to production) | refresh only | e2e/journeys/j01-j04-revenue-entry.spec.ts | harness seen red 21/12 06:39 (planted page) | PASS 21/12 06:40 | UNI-4148 | PARTIAL: lane B not run; handoff to checkout not traced |
| J02 | Pricing to membership enrol | anonymous | `/pricing` → membership link | target under 400 with a heading | ✓/✓/✓ | PASS (evidence/lane-a) | not run (UNI-4165) | page navigation only | n/a | same spec | as above | PASS 21/12 06:40 | UNI-4148 | PARTIAL: lane B not run; handoff not traced |
| J03 | Login refuses an empty submit | anonymous | `/login` → submit empty | stays on `/login`, no console error | ✓/✓/✓ | PASS (evidence/lane-a) | not run (UNI-4165) | none | n/a | same spec | as above | PASS 21/12 06:40 | UNI-4148 | PARTIAL: lane B not run; no data handoff |
| J04 | Home page links all resolve | anonymous | `/` → request every same-site link | every link under 400 | ✓/✓/✓ (tablet: trace, no screenshot) | PASS (evidence/lane-a) | not run (UNI-4165) | none | n/a | same spec | as above | PASS 21/12 06:40 | UNI-4148 | PARTIAL: lane B not run; no data handoff |

Not yet in the matrix (UNVERIFIED): sign-up, login with a real account, password reset, paid enrolment through Stripe test
mode, payment success, receipt email, course access and progress, membership purchase and renewal, certificates and CEC
submission, admin payment views. These need approved test accounts (`docs/audit/test-accounts.md`).
