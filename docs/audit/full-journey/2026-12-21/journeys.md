# Journeys, CARSI, round 1 (21/12/2026)

Round 1 covers the anonymous money entry points only, on production (https://carsi.com.au, commit 465ca6b7), read-only.
No sign-up, checkout session, purchase or message is created: each of those writes to production, and
`docs/audit/test-accounts.md` does not exist yet, so there is no approved test account. Signed-in and paid
journeys are listed at the end as not yet tested.

Every journey runs on desktop (1440x900), tablet (iPad Pro 11) and mobile (iPhone 15). Spec:
`e2e/journeys/j01-j04-revenue-entry.spec.ts`, config `e2e/journeys/playwright.config.ts` (retries 0).

## J01 Catalogue to a course's enrol call to action
| Step | Action | Expected | Data / owner |
|---|---|---|---|
| 1 | Open `/` | page loads, title names CARSI | static |
| 2 | Open `/courses` | course cards are visible and link to `/courses/<slug>` | catalogue (Prisma `Course`) |
| 3 | Open the first course | course heading visible | course row |
| 4 | Look for the call to action | an enrol, buy or start button or link is visible | none yet (next step would create a checkout) |
| 5 | Refresh | course page still renders | none |
Before: none. After (not tested in round 1): enrol page, Stripe checkout, payment success, enrolment row, receipt email.

## J02 Pricing to membership enrol
| Step | Action | Expected | Data / owner |
|---|---|---|---|
| 1 | Open `/pricing` | heading visible | static and plan data |
| 2 | Follow the first visible membership link | target page returns under 400 and shows a heading | none |
Note: `/membership` itself returns 404 on production; `/membership/enrol` returns 200. Nothing on the home page links to `/membership` (J04).

## J03 Login refuses an empty submit
| Step | Action | Expected | Data / owner |
|---|---|---|---|
| 1 | Open `/login` | a form with a submit button | auth |
| 2 | Submit with both fields empty | stays on `/login`, no console error | none |

## J04 Every same-site link on the home page resolves
| Step | Action | Expected |
|---|---|---|
| 1 | Open `/`, collect every same-site link | each returns a status under 400 |

## Not tested in round 1 (needs test accounts or Phill's GO)
- Sign up, verify email, first login, forgot password.
- Enrol in a paid course through Stripe test mode, payment success page, enrolment row, receipt email, course access.
- Membership purchase and renewal; owner-circle and CCW roadshow purchases.
- Learner dashboard, course progress persistence across logout and return, certificate and CEC submission.
- Admin views (`/admin/unfulfilled-payments`, `/admin/yearly-membership`).
