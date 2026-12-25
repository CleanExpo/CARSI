# Membership journey QA audit

**Date:** 2026-12-23  
**Environment:** Local dev (`http://localhost:3000`), `DATABASE_URL` loopback, `STRIPE_SECRET_KEY` sk_test_* (verified; stopped would occur on sk_live or non-loopback DB).  
**Plan doc:** `docs/product/membership-plan.md` — **not found**; used `docs/specs/next-step-up.spec.md`, `docs/runbooks/rana-stripe-connection.md`, and code.  
**Diff base:** `origin/main` + uncommitted membership UX (EnrolButton, `/membership` redirect, status 503, offer copy).

---

## What passed

| Area                                           | Evidence                                                                                                                                     |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `/membership` → `/membership/enrol` with query | Browser: `utm_source=qa` preserved (`membership-root-redirect.ts`, e2e spec).                                                                |
| Stripe test key only                           | `.env` uses `sk_test_`; no `sk_live_` in repo grep for this session.                                                                         |
| DB local disposable                            | `DATABASE_URL=postgresql://root:root@localhost:5432/carsi`.                                                                                  |
| `next=` open redirect blocked                  | Code: `safeNextPath` / `isSafeInternalPath` reject `//evil` and absolute URLs (`membership-signup-path.ts:29-33`, `guest-recovery-path.ts`). |
| Checkout return URL not arbitrary external     | `getCheckoutReturnUrl` (`app-url.ts:69-78`).                                                                                                 |
| Enrolment gate server-side                     | `POST /api/lms/subscription/enroll` → `getEntitlements()` (`enroll/route.ts:58-70`).                                                         |
| Membership status fail-closed on DB error      | `status/route.ts:53-69` → 503 + `status_check_failed`; EnrolButton hides purchase (`enrol-button-membership.ts:59-64`).                      |
| Double-click guard on enrol                    | `submittingRef` in `EnrolButton.tsx`.                                                                                                        |
| Duplicate webhook idempotency                  | Existing `stripe_webhook_events` (not re-tested live).                                                                                       |
| Unit tests (membership slice)                  | `enrol-button-membership`, `membership-signup-path`, `membership-offer-copy`, `payment-confirmation` trial helper.                           |

---

## Not tested (could not or not configured)

| Scenario                                          | Reason                                                                                                                                                                 |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full Stripe Checkout (guest / member)             | `SUBSCRIPTIONS_ENABLED` not set in local `.env` → UI shows **Coming soon** on `/membership/enrol` (browser). Restart dev with `SUBSCRIPTIONS_ENABLED=true` to re-test. |
| Declined card, double subscribe, Back from Stripe | Requires enabled checkout + Stripe session (not run).                                                                                                                  |
| Session expire during checkout                    | Not run.                                                                                                                                                               |
| Webhook delay / duplicate / out-of-order          | No `membership-golden-path.pg.test.ts` on branch; not injected locally.                                                                                                |
| Simulated member states (trialing, grace, lapsed) | Needs DB fixtures + enabled flag; not run in browser.                                                                                                                  |
| Another user’s `session_id` on success URL        | Stripe `checkCheckoutPayment` + product guard (`subscribe/success/page.tsx`); not executed against Stripe.                                                             |
| 375 / 768 / 1440 visual regression                | Partial browser check mobile width only on enrol page; full matrix not run.                                                                                            |
| Screen reader formal pass                         | Snapshot/a11y tree only; no NVoice/VoiceOver session.                                                                                                                  |
| Production / staging deploy                       | Out of scope (local only).                                                                                                                                             |

---

## Issues (reproduced or code-confirmed)

### MQ-001 — High — Bug — Membership checkout disabled locally with no env hint

| Field    | Detail                                                                                                            |
| -------- | ----------------------------------------------------------------------------------------------------------------- |
| Steps    | Open `/membership/enrol` without `SUBSCRIPTIONS_ENABLED=true`.                                                    |
| Expected | Clear dev/staging setup note or enabled test env.                                                                 |
| Actual   | “Coming soon” only; easy to misread as production behaviour.                                                      |
| Evidence | Browser snapshot 2026-12-23; `subscriptions-flag.ts:23-24`.                                                       |
| File     | `.env.example:233` (documents flag); local `.env` omits it.                                                       |
| Fix      | Document in runbook; optional dev banner when NODE_ENV=development and flag off. **Ask before prod flag change.** |

### MQ-002 — Medium — UX — Trial success page implied paid receipt (fixed in this pass)

| Field               | Detail                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------- |
| Steps               | Complete membership checkout with 7-day trial (`no_payment_required`).                 |
| Expected            | Copy states trial started; no “receipt for yearly payment” yet.                        |
| Actual (before fix) | “Your membership starts now” / receipt wording (`SubscribeSuccessClient.tsx`).         |
| Fix                 | Trial-aware copy via `isTrialMembershipCheckout` + `trialStart` prop.                  |
| File                | `payment-confirmation.ts`, `subscribe/success/page.tsx`, `SubscribeSuccessClient.tsx`. |

### MQ-003 — Medium — UX — No trial/renewal/cancel copy before payment on enrol (fixed in this pass)

| Field               | Detail                                                                                            |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| Steps               | Open `/membership/enrol` or `/subscribe` with flag on.                                            |
| Expected            | 7-day trial, $795/year GST, first charge in Stripe, renewal, cancel path.                         |
| Actual (before fix) | Price only; CTA “Start membership — $795 / year”.                                                 |
| Fix                 | `membership-offer-copy.ts`, `MembershipCommercialBlock`, unified **Start yearly membership** CTA. |
| File                | `SubscribeCta.tsx`, `membership/enrol/page.tsx`.                                                  |

### MQ-004 — Medium — Bug — Register resume ignored `/membership/enrol` (fixed in this pass)

| Field               | Detail                                                                         |
| ------------------- | ------------------------------------------------------------------------------ |
| Steps               | Register from `/register?next=/membership/enrol`.                              |
| Expected            | After signup, auto-checkout or return to enrol.                                |
| Actual (before fix) | Only `/subscribe` treated as membership resume (`isMembershipCheckoutResume`). |
| Fix                 | Resume paths include `/membership/enrol`; signup link points to enrol.         |
| File                | `membership-signup-path.ts`, `register-form.tsx`.                              |

### MQ-005 — Medium — Bug — Prerequisite API failure unlocked purchase UI (fixed in this pass)

| Field               | Detail                                                                         |
| ------------------- | ------------------------------------------------------------------------------ |
| Steps               | Signed-in user, course with prerequisites, force `/prerequisites` API failure. |
| Expected            | Fail closed (no purchase/enrol) until verified.                                |
| Actual (before fix) | `.catch` set `unlocked` (`EnrolButton.tsx:141-143`).                           |
| Fix                 | `check_failed` state + Try again.                                              |
| File                | `EnrolButton.tsx`.                                                             |

### MQ-006 — Medium — Bug — Route inventory / analytics lists missing `/membership` (fixed in this pass)

| Field    | Detail                                                                    |
| -------- | ------------------------------------------------------------------------- |
| Steps    | Run `npm run test:unit` → inventory tests.                                |
| Expected | `SITE_PAGE_PATTERNS`, `PUBLIC_ROUTES`, page count match repo.             |
| Actual   | Missing `/membership`; `SITE_TOTAL_PAGE_FILE_COUNT` 182 vs 189.           |
| Fix      | Added route; count → 189.                                                 |
| File     | `site-page-patterns.ts`, `public-routes.ts`, `public-route-inventory.ts`. |

### MQ-007 — Low — UX — `/membership/enrol` duplicate price + commercial block layout

| Field        | Detail                                                                      |
| ------------ | --------------------------------------------------------------------------- |
| Steps        | View enrol page with flag on.                                               |
| Expected     | Single clear focal point.                                                   |
| Actual       | H1 price **and** commercial block repeat price (after fix).                 |
| Proposed fix | Drop large numeric H1 on enrol; let commercial block own price (UX polish). |

### MQ-008 — Low — UX — `trial_end` always null in status API

| Field        | Detail                                                                        |
| ------------ | ----------------------------------------------------------------------------- |
| Steps        | `GET /api/lms/subscription/status` while trialing.                            |
| Expected     | Optional `trial_end` for UI.                                                  |
| Actual       | Hard-coded `null` (`status/route.ts:48`).                                     |
| Proposed fix | Map from subscription row if stored. **Touches entitlement/API — ask first.** |

### MQ-009 — Low — UX — Success page confirms Stripe session, not DB webhook

| Field        | Detail                                                                    |
| ------------ | ------------------------------------------------------------------------- |
| Steps        | Land on `/subscribe/success` before webhook writes `lms_subscriptions`.   |
| Expected     | User told access may take a moment if needed.                             |
| Actual       | Welcome UI; enrol may 403 until webhook (server still fail-closed).       |
| Proposed fix | Return/poll flow (`/subscribe/return`) — separate feature; **ask first.** |

### MQ-010 — Low — Bug — React hydration warning on membership enrol page

| Field        | Detail                                                                     |
| ------------ | -------------------------------------------------------------------------- |
| Steps        | Load `/membership/enrol`, open issues overlay.                             |
| Expected     | Clean console.                                                             |
| Actual       | Hydration error referenced `CookieSettingsButton.tsx` in browser.          |
| File         | `src/components/privacy/CookieSettingsButton.tsx` (line cited in overlay). |
| Proposed fix | Investigate SSR/client mismatch (may be pre-existing).                     |

---

## Suspicions (not reproduced)

- Second free trial for same account: Stripe/customer linkage depends on checkout route (not exercised).
- Opening another user’s certificate URL: credential routes not fuzzed this session.
- Team purchase while subscribed: UI hides options when `subscribed`; team path on prereq lock still visible — server must enforce.
- `membership-checkout.test.tsx` / pricing page still lack commercial block on `PricingTiers` card only (not fully aligned with three-page plan).

---

## Retest after fixes (2026-12-23)

| Check                                                    | Result                                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run type-check`                                     | PASS                                                                                                   |
| `npm run lint`                                           | PASS (1 unrelated warning)                                                                             |
| `npm run build`                                          | PASS                                                                                                   |
| Membership-focused vitest (10 files, 93 tests)           | PASS                                                                                                   |
| `PUBLIC_ROUTES` / `SITE_PAGE_PATTERNS` / inventory count | PASS                                                                                                   |
| Full `npm run test:unit`                                 | **15 failures** in 6 files (flaky/timeouts/snapshots; unchanged from pre-fix baseline on this machine) |

Browser re-check with `SUBSCRIPTIONS_ENABLED=true` still recommended for checkout paths.

---

## Proven (golden path automation, 2026-12-25)

| Artifact                                           | Role                                                                                                                                                                                                                    |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/server/membership-golden-path.pg.test.ts` | Signed webhooks → `lms_subscriptions` → `/api/lms/subscription/enroll` → lesson/quiz → `certificate_issued_at`; duplicate, bad signature, out-of-order cancel, grace/lapse (`npm run test:pg`, `CARSI_PG_DISPOSABLE=1`) |
| `docs/runbooks/membership-golden-path.md`          | Short manual steps + SQL checks                                                                                                                                                                                         |
| `scripts/membership-stripe-test-clock.ts`          | Test Clock helper (`npm run membership:stripe-test-clock`, test keys only)                                                                                                                                              |
