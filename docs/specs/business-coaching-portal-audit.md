# Business Coaching portal — product audit

**Product:** CARSI Business Coaching — **AUD $495/month** (`carsiCoachingMonthlyPriceCents = 49_500`).  
**Primary public URL:** `/ccw-training` · **Portal:** `/dashboard/coaching`  
**Methods:** Code and test audit; alignment with `docs/runbooks/product-excellence-smoke.md`, `coaching-slices-production-env.md`, GP-634 / UNI-3476 traceability.  
**Out of scope:** Owner Circle (`/programs/owner-circle`, seat events) — separate commercial product; CCW roadshow workshop checkout — linked but not the $495 subscription.

**Browser verification:** Not executed in this session (no staging credentials). Manual rows reference `docs/runbooks/release-verification.md` M-11 and coaching smoke § GP-634.

---

## 1. Executive summary

| Dimension                          | Verdict                                                                                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Proposition & pricing transparency | **Strong** on `/ccw-training` — $495/mo in metadata, hero, CTA, inclusions, FAQ, GST note. Training menu exposes “Business Coaching”.                                                       |
| Purchase path                      | **Stripe subscription** when `CARSI_COACHING_MONTHLY_ENABLED` (default on unless `false`); honest “Checkout opening soon” when disabled. 401 → register with `next=`. Success → portal CTA. |
| Portal IA                          | **12 workspace routes** (feature-flagged Progress when accountability on); mobile drawer; LMS profile/settings cross-links.                                                                 |
| Onboarding                         | **4-step gate** (profile → assessment → submit → session in DB) before `active` home; assessment_pending state while plan not approved.                                                     |
| Booking                            | **Never dead** — `CARSI_COACHING_BOOKING_URL` or mailto fallback; helper copy explains external scheduler vs portal session list.                                                           |
| Billing                            | **Stripe Customer Portal** for entitled editors; status, cancel-at-period-end, **past_due** notice (7-day grace aligned with membership rules).                                             |
| Permissions                        | **Fail-closed** entitlement; canceled-in-period still entitled; refunded/unpaid blocked (GP-641 sweep with coaching reader).                                                                |
| Gaps                               | External Calendly does not auto-complete onboarding step until a session exists in DB; **no manual staging matrix** in this pass; optional feature flags off → routes 404.                  |

**Shipped in this audit (copy-only, no commercial rule changes):** clearer session onboarding + booking helper; billing past_due + locked subscribe link.

---

## 2. Journey map

### 2.1 Public discovery → purchase

| Step              | Route / module                        | Behaviour                                                                      | Evidence                               |
| ----------------- | ------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------- |
| Discovery (nav)   | `public-nav.ts` → Training menu       | “Business Coaching” → `/ccw-training` (`coaching_cta` analytics in tests)      | `TrainingMenu.test.tsx`                |
| CCW training hub  | `/ccw-training`                       | Pillars, inclusions, portal preview, compare table, FAQ, subscribe CTA         | `CcwBusinessCoachingClient.tsx`        |
| Pricing context   | On-page + `BusinessOffersCompare`     | Monthly coaching vs workshops; **does not replace** `/pricing` membership SKUs | `ccw-training/page.tsx`                |
| Checkout          | `POST /api/coaching/monthly/checkout` | Stripe Checkout; success `/ccw-training/success`                               | `carsi-coaching-monthly-checkout.ts`   |
| Post-pay          | Success page                          | Fulfillment hook + “Open coaching portal”                                      | `ccw-training/success/page.tsx`        |
| Visitor (no auth) | Subscribe click                       | 401 → `/register?next=/ccw-training`                                           | `BusinessCoachingMonthlySubscribe.tsx` |

### 2.2 Authenticated non-subscriber

| Step                          | Behaviour                                                              |
| ----------------------------- | ---------------------------------------------------------------------- |
| Login → `/dashboard/coaching` | Auth required (`layout.tsx`); `homeState=locked`, `access.mode=locked` |
| Locked home                   | Subscribe CTA + “View programme” → `/ccw-training`                     |
| Sidebar                       | Full nav visible; edit APIs gated via `access.canEdit`                 |
| Sessions / billing            | Empty/subscribe messaging; billing links to programme price            |

### 2.3 Active subscriber

| Step                      | Behaviour                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Home states               | `onboarding` → `assessment_pending` → `active` (`carsi-coaching-portal-dashboard.ts`)                                          |
| Onboarding                | Profile, assessment, submit packet, session booked (DB)                                                                        |
| Active home               | Month summary, quick links, plan/actions, marketing spotlight, upcoming session, Ask Coach (if flag), accountability (if flag) |
| Plan / actions / progress | CRUD via portal APIs; staff-proposed actions hidden until approved                                                             |
| Marketing pack            | Build → proposed fixes queue (admin); first-win UX tested in smoke                                                             |
| TradeHall                 | Passport + seminar player                                                                                                      |
| Billing                   | $495/mo label; Stripe portal button                                                                                            |

### 2.4 Subscription edge states

| State                                                | Portal access (`decideCoachingPortalEntitlement`)            | UI                           |
| ---------------------------------------------------- | ------------------------------------------------------------ | ---------------------------- |
| `active` / `trialing`                                | Entitled                                                     | Full workspace               |
| `past_due` (within grace)                            | Entitled (via `decideMembershipEntitlement`)                 | Billing warns to update card |
| `canceled` / `cancelled` + future `currentPeriodEnd` | Entitled until period end                                    | “Access until” + cancel copy |
| `unpaid` / refunded / lapsed / no row                | Not entitled                                                 | Locked home                  |
| Staff LMS admin                                      | `staff_preview` — read ActiveHome with banner; Ask Coach 403 | `CoachingPortalHome.tsx`     |
| `CARSI_COACHING_PORTAL_DEV_UNLOCK` (non-prod)        | Edit without sub                                             | Must never be production     |

### 2.5 Missing booking configuration

| Config                                     | CTA            | Copy                                                      |
| ------------------------------------------ | -------------- | --------------------------------------------------------- |
| `CARSI_COACHING_BOOKING_URL` unset/invalid | Mailto support | `externalConfigured: false` — honest “not configured yet” |
| Valid HTTPS URL                            | External tab   | `Book your session` + scheduling helper                   |

---

## 3. Review criteria (1–12)

| #   | Criterion                   | Score  | Notes                                                                                                   |
| --- | --------------------------- | ------ | ------------------------------------------------------------------------------------------------------- |
| 1   | Coaching proposition        | **A-** | Horizontal/direction/sale-ready narrative on `/ccw-training`; separate from course catalogue            |
| 2   | Pricing transparency        | **A**  | $495/mo single source (`carsi-coaching-monthly.ts`); GST on CTA; growth services quoted separately      |
| 3   | Purchase experience         | **A-** | Stripe + disabled-state honesty; success → portal; webhook fulfillment (CI/pg tests elsewhere)          |
| 4   | Onboarding                  | **B+** | Clear 4 steps; session step depends on DB session (external book explained post-fix)                    |
| 5   | Portal navigation           | **A-** | Grouped sidebar; 10+ items — mobile drawer works; no ccw link in shell footer (program via locked home) |
| 6   | Session discovery / booking | **B+** | Upcoming from DB; book CTA always resolves; no in-app scheduler                                         |
| 7   | Billing clarity             | **A-** | Plan, status, period end, cancel, past_due, Stripe portal                                               |
| 8   | Feature access              | **A**  | Feature flags + `canEdit`; Ask Coach / Progress behind env                                              |
| 9   | Empty states                | **A-** | `CoachingEmptyState` on sessions; marketing first-win                                                   |
| 10  | Mobile                      | **B**  | Sticky header + drawer; footer nav patterns differ from learner shell — spot-check M-12                 |
| 11  | Subscription changes        | **A**  | Stripe portal only (no custom cancel in-app) — policy preserved                                         |
| 12  | Error handling              | **A-** | Checkout/billing errors surfaced; booking never empty href                                              |

---

## 4. Issue register

| ID                  | Sev | Finding                                                                                                                                    | Status                                                     |
| ------------------- | --- | ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| **COACH-AUDIT-001** | P2  | Onboarding “session booked” requires `lmsCoachingSession` row — external Calendly alone leaves step incomplete and `homeState=onboarding`. | **Mitigated** (copy in dashboard step + booking helper)    |
| **COACH-AUDIT-002** | P2  | Locked members see full sidebar (Billing, Marketing, etc.) with read-only/empty views — can feel like broken entitlements.                 | **Open** — consider hiding non-Home nav when `mode=locked` |
| **COACH-AUDIT-003** | P3  | `past_due` grace entitled but easy to miss without visiting Billing.                                                                       | **Partial** — billing notice added; no global banner       |
| **COACH-AUDIT-004** | P3  | Staff preview shows subscriber UI without data — intentional; Ask Coach blocked with message.                                              | **Accepted**                                               |
| **COACH-AUDIT-005** | P2  | Manual staging journey not run in this session (M-11, smoke §8–9).                                                                         | **Open**                                                   |
| **COACH-AUDIT-006** | P3  | Owner Circle vs $495 coaching — different paths; operators must not confuse admin `/admin/business-coaching` roster.                       | **Documented**                                             |
| **COACH-AUDIT-007** | P3  | Public mobile sticky CTA on `/ccw-training` flagged in public UX audit — not re-tested here.                                               | **Open** (PX-PUB-009)                                      |

---

## 5. Improvements delivered (this pass)

| Change                                                 | File                                 |
| ------------------------------------------------------ | ------------------------------------ |
| Session onboarding explains DB vs external booking     | `carsi-coaching-portal-dashboard.ts` |
| External scheduler helper mentions portal session list | `coaching-booking-destination.ts`    |
| `past_due` payment notice on Billing                   | `CoachingModulePages.tsx`            |
| Locked billing links to programme with $495 label      | `CoachingModulePages.tsx`            |

No changes to Stripe amounts, webhook logic, entitlement decision core, or assessment/coach approval rules.

---

## 6. Subscription & permission test results

### 6.1 Unit tests (executed)

```bash
npm run test:unit -- \
  src/lib/coaching-portal/coaching-booking-destination.test.ts \
  src/lib/server/carsi-coaching-entitlement.test.ts \
  src/lib/coaching-portal/coaching-home-month-summary.test.ts \
  src/lib/coaching-portal/coaching-home-month-summary.matrix.test.ts \
  src/components/coaching-portal/CoachingMarketingPackPage.test.tsx \
  src/components/ccw/coaching-offer.test.tsx \
  src/lib/marketing/carsi-coaching-program.test.ts
```

| Suite                                                                  | Tests                                                      |
| ---------------------------------------------------------------------- | ---------------------------------------------------------- |
| Above batch                                                            | **30 passed**                                              |
| `subscription-reversal-before-row.test.ts` (coaching kind in CI suite) | GP-641 coaching entitled/blocked — run in full `test:unit` |

### 6.2 Entitlement matrix (code + unit)

| Input                              | `decideCoachingPortalEntitlement` |
| ---------------------------------- | --------------------------------- |
| `null`                             | not entitled                      |
| `active` + future period end       | entitled                          |
| `canceled` + future period end     | entitled                          |
| `unpaid` after refund (GP-641)     | not entitled                      |
| `past_due` within 7d of period end | entitled (membership core)        |

### 6.3 Permission matrix

| Actor              | `entitled` | `canEdit` | Portal experience     |
| ------------------ | ---------- | --------- | --------------------- |
| Visitor            | —          | —         | Redirect login        |
| Logged in, no sub  | false      | false*    | Locked home           |
| Active subscriber  | true       | true      | Full                  |
| Canceled in period | true       | true      | Full + billing notice |
| LMS admin, no sub  | false      | true**    | Staff preview banner  |
| Partner demo email | true?      | per row   | Demo banner           |

\*Unless dev unlock. \*\*Admin edit for support; not entitlement.

---

## 7. Module inventory (in scope, existing)

| Area             | Member route                     | Key implementation                           |
| ---------------- | -------------------------------- | -------------------------------------------- |
| Portal home      | `/dashboard/coaching`            | `CoachingPortalHome.tsx`                     |
| My plan          | `/plan`                          | `CoachingModulePages` plan section           |
| Actions          | `/actions`                       | Actions API + filters                        |
| Progress         | `/progress`                      | Accountability flag                          |
| Sessions         | `/sessions`                      | Sessions API + `CoachingBookSessionCta`      |
| Session prep     | `/session`                       | Prep card                                    |
| Marketing pack   | `/marketing`                     | `CoachingMarketingPackPage.tsx`              |
| Resources        | `/resources`                     | Resource list                                |
| TradeHall        | `/tradehall`                     | Passport + seminar player                    |
| Billing          | `/billing`                       | Stripe portal POST                           |
| Growth services  | `/services`                      | Quote dialog                                 |
| Onboarding       | `/onboarding/*`                  | Profile, assessment, submit, packet          |
| Public programme | `/ccw-training`                  | `CcwBusinessCoachingClient`                  |
| Checkout API     | `/api/coaching/monthly/checkout` | Monthly Stripe session                       |
| Admin ops        | `/admin/coaching-*`              | Out of member audit but supports fulfillment |

---

## 8. External configuration requirements

From `docs/runbooks/coaching-slices-production-env.md`:

| Variable                                                                   | Required for                     |
| -------------------------------------------------------------------------- | -------------------------------- |
| `DATABASE_URL`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `JWT_SECRET` | Checkout + portal                |
| `CARSI_COACHING_MONTHLY_ENABLED`                                           | Omit or `true` for $495 checkout |
| `CARSI_COACHING_BOOKING_URL`                                               | External booking (else mailto)   |
| `CARSI_COACHING_ASSISTANT_ENABLED`                                         | Ask my coach                     |
| `CARSI_COACHING_ACCOUNTABILITY_ENABLED`                                    | Progress nav + visit beacon      |
| `CARSI_COACHING_ACCOUNTABILITY_EMAILS_ENABLED`                             | Cron nudges (+ `CRON_SECRET`)    |
| `OPENROUTER_API_KEY`                                                       | Ask coach LLM                    |
| `CARSI_COACHING_MONTHLY_NOTIFY_EMAIL`                                      | Ops alerts (optional)            |
| `NEXT_PUBLIC_APP_URL`                                                      | Email/deep links                 |
| **Must NOT set** `CARSI_COACHING_PORTAL_DEV_UNLOCK` on production          | Boot guard                       |

UNI-3476 open ops: `CARSI_COACHING_BOOKING_URL` on DigitalOcean; analytics keys for `course_cta` / pack events.

---

## 9. Manual verification playbook

| Persona              | Steps                                               | Expected                                |
| -------------------- | --------------------------------------------------- | --------------------------------------- |
| Visitor              | Training menu → `/ccw-training`                     | $495/mo visible; CTA honest if flag off |
| Unauthenticated      | Subscribe                                           | Register/login return path              |
| New subscriber       | Pay test → success → portal                         | Locked → onboarding checklist           |
| Onboarding           | Complete profile/assessment/submit                  | Email packet; session step guidance     |
| Booking missing URL  | Sessions                                            | Mailto CTA + helper                     |
| Booking configured   | Sessions                                            | New tab scheduler                       |
| Active               | Home month summary, marketing build, billing portal |                                         |
| Cancel at period end | Billing                                             | Access until date                       |
| past_due             | Billing                                             | Warning + Stripe update                 |
| Lapsed               | Login portal                                        | Locked home                             |
| Mobile 375px         | Drawer nav + subscribe CTA                          | M-12                                    |

Record: `docs/templates/release-verification-record.md` after staging pass.

---

## 10. Remaining gaps

1. **COACH-AUDIT-005** — Human staging sign-off.
2. **COACH-AUDIT-002** — Locked nav simplification (product decision).
3. **COACH-AUDIT-001** — Operational process: ensure Phill/admin creates session rows after Calendly (or future webhook).
4. **E2E** — `npm run test:pg` / smoke when DB available.
5. **Analytics** — Verify `coaching_cta`, marketing pack events on deployed env with consent.

---

**Document status:** Audit complete for engineering handoff; staging validation pending §9.
