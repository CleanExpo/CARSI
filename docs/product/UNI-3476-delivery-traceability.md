# UNI-3476 — delivery traceability (Phases 0–5)

**Linear:** [UNI-3476 — Improve CARSI Product Experience, Coaching Conversion, Release Quality & Analytics](https://linear.app/unite-group/issue/UNI-3476/improve-carsi-product-experience-coaching-conversion-release-quality)

**Branches:** `rana/uni-3476-product-experience` (traceability docs) · Phases 0–5 features on `main` · LMS journey work merged separately (`feat/lms-interactive-learning-recommendations`).

## Acceptance criteria map

| Criterion | Status | Evidence |
| --------- | ------ | -------- |
| Single documented command verifies key journeys | Done | `npm run verify:product-excellence` → `scripts/product-excellence-smoke.mjs`, `docs/runbooks/product-excellence-smoke.md` |
| Release verification system (PX-P1-04) | Done | `docs/runbooks/release-verification.md`, `npm run verify:release-candidate`, `docs/templates/release-verification-record.md` |
| Authority pages: courses + conversion CTAs | Done | `RoleGuideStartHereSection`, `src/lib/marketing/role-guide-conversion.ts` |
| Coaching members see monthly progress | Done | `buildCoachingHomeMonthSummary`, `CoachingMonthSummaryCard`, `CoachingPortalHome.tsx` |
| First marketing pack starting point | Done | `CoachingMarketingPackFirstWin.tsx`, pack page tests in smoke |
| Employer trust accurate | Done | `roleGuideEmployerTrustLinks()`, conversion tests |
| AI in Business publication gates documented | Done | `docs/product/ai-in-business-publication-gates.md` (UNI-2934 media remains external) |
| Product analytics events consistent | Done | `CarsiProductEventCollector`, `docs/product/analytics-events.md`, `carsi-events.ts` |
| GA4/PostHog when env configured | Done | Consent-gated `trackCarsiProductEvent`; manual step in smoke runbook |
| Automated tests pass | Done | `verify:product-excellence` (run before release) |
| Manual browser verification documented | Done | `docs/runbooks/product-excellence-smoke.md` manual checklist |

## Phase entrypoints

See `docs/product/PRODUCT_EXCELLENCE_PLAN.md` for the phase → code map.

## Production handover (founder / ops — not code)

- [ ] `CARSI_COACHING_BOOKING_URL` on DigitalOcean
- [ ] Coaching env per `docs/runbooks/coaching-slices-production-env.md` (`CARSI_COACHING_BOOKING_URL`, flags)
- [ ] `NEXT_PUBLIC_GA_MEASUREMENT_ID` and optional PostHog keys
- [ ] `npm run verify:release-candidate` on staging/production candidate SHA (or CI equivalent)
- [ ] Manual customer-journey checklist completed; file `docs/evidence/release-records/` from `docs/templates/release-verification-record.md`
- [ ] Release approval before prod deploy (Phill)

## Related engineering (not UNI-3476 acceptance)

- **LMS smart journey + interactive sync** — `LearnerLearningJourneyPanel`, `npm run verify:product-excellence` learner-journey vitest step; requires `prisma migrate deploy` for `interactive_progress`.
- **Learner lifecycle nudges (P0)** — `docs/specs/learner-lifecycle-emails.md`, cron `/api/cron/learner-lifecycle-nudges`; emails off until `CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED=true`.
- **UNI-2934** — Ivi Sims AI business talk media (Phase 4); public promotion blocked until gates in `ai-in-business-publication-gates.md`.

## Verification log (engineering)

```bash
npm run verify:release-candidate
# or --skip-build / --skip-lint for iteration; full gate before Phill deploy
```

| Date       | SHA (local `main`, pre-push) | `verify:product-excellence` | Notes |
| ---------- | ---------------------------- | --------------------------- | ----- |
| 2026-11-29 | `4833028b` (local `main`)    | PASS                        | LMS journey UI polish, Phase 5 CTA contexts, `hasLearnerJourneyContent` in smoke |
| 2026-12-06 | `4fec8049` (`main`)          | PASS                        | Product excellence bundle on `main`; Phill lifecycle caps; course-visibility guard clean |
| 2026-12-06 | `da1e39e3` (`staging`)      | PASS (local)                | PX-P1/P2/P3 product excellence bundle; analytics context allow-list; release verification runbook |

Record date, branch SHA, and pass/fail in Linear when closing UNI-3476.