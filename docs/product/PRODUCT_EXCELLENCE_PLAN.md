# CARSI product excellence plan (Phases 0–5)

**Linear parent:** [UNI-3476](https://linear.app/unite-group/issue/UNI-3476/improve-carsi-product-experience-coaching-conversion-release-quality)  
**Traceability:** `docs/product/UNI-3476-delivery-traceability.md`

**Owner:** engineering + founder QA  
**Goal:** Tight discover → trust → convert → deliver → expand loops with measurable gates.

| Phase | Theme                       | Repo entrypoint                                                                                 |
| ----- | --------------------------- | ----------------------------------------------------------------------------------------------- |
| 0     | Prove release               | `docs/runbooks/release-verification.md`, `npm run verify:release-candidate`, `npm run verify:product-excellence` |
| 1     | Conversion & relevance      | `src/lib/marketing/role-guide-conversion.ts`, `RoleGuideStartHereSection`                       |
| 2     | Coaching premium            | `CoachingMonthSummaryCard`, marketing pack first-win steps                                      |
| 3     | Employer trust              | `roleGuideEmployerTrustLinks()` on role guides                                                  |
| 4     | AI in Business (controlled) | `docs/product/ai-in-business-publication-gates.md`                                              |
| 5     | Ops & measurement           | `CarsiProductEventCollector`, `docs/product/analytics-events.md`, coaching env runbook § GP-634 |

Run Phase 0 on the release candidate SHA before deploy; after deploy complete the manual record:

```bash
npm run verify:release-candidate
# Manual: docs/templates/release-verification-record.md
```

After LMS journey merges, the same command also exercises learner-journey and interactive-store unit tests (see smoke script).

**Client walkthrough:** `docs/product/client-demo-product-evolution.md` — before/after script for Phill.
