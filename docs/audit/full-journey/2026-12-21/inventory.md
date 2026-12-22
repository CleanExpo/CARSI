# Inventory, CARSI, 21/12/2026

Made by `skills/full-journey-audit/scripts/inventory.py` (skills-library #474) on commit 465ca6b7, the commit production reports at `/api/health` (`build.commit`, source `CARSI_BUILD_SHA`). Rows are leads to check in the running app, not verdicts. Full rows: `inventory.json` in this folder.

| Kind | Count |
|---|---|
| placeholder | 120 |
| buttons | 130 |
| page | 189 |
| api | 209 |
| form | 72 |
| unlinked_page | 35 |
| integration | 8 |

## Integrations found in code

| Integration | Files | Example file |
|---|---|---|
| auth | 34 | `app/(coaching-portal)/dashboard/coaching/layout.tsx` |
| email | 5 | `app/api/admin/iicrc-cec-submissions/process/route.ts` |
| notifications | 227 | `tailwind.config.ts` |
| openai_anthropic | 34 | `app/robots.ts` |
| pdf | 3 | `src/lib/server/proof-pack-pdf.ts` |
| prisma | 226 | `prisma.config.ts` |
| stripe | 138 | `app/(public)/privacy/page.tsx` |
| webhook | 51 | `app/api/lms/enrollments/guest-complete/route.ts` |

## Money and account pages (in scope for round 1)

| Route | File |
|---|---|
| `/unsubscribe` | `app/unsubscribe/page.tsx` |
| `/submit/[type]/success` | `app/(public)/submit/[type]/success/page.tsx` |
| `/subscribe` | `app/(public)/subscribe/page.tsx` |
| `/subscribe/success` | `app/(public)/subscribe/success/page.tsx` |
| `/programs/owner-circle/success` | `app/(public)/programs/owner-circle/success/page.tsx` |
| `/courses/[slug]/enrol` | `app/(public)/courses/[slug]/enrol/page.tsx` |
| `/courses/[slug]/payment-success` | `app/(public)/courses/[slug]/payment-success/page.tsx` |
| `/events/ccw-roadshow/success` | `app/(public)/events/ccw-roadshow/success/page.tsx` |
| `/pricing` | `app/(public)/pricing/page.tsx` |
| `/membership/enrol` | `app/(public)/membership/enrol/page.tsx` |
| `/ccw-training/success` | `app/(public)/ccw-training/success/page.tsx` |
| `/register` | `app/(auth)/register/page.tsx` |
| `/login` | `app/(auth)/login/page.tsx` |
| `/admin/unfulfilled-payments` | `app/(admin)/admin/unfulfilled-payments/page.tsx` |
| `/admin/yearly-membership` | `app/(admin)/admin/yearly-membership/page.tsx` |

## Pages nothing links to (35 leads, not yet checked)


- `/agents`
- `/agents/components`
- `/ai-website`
- `/ccw-training/success`
- `/confirm-email`
- `/courses/water-damage-restoration-fundamentals/interactive-pilot`
- `/dashboard/admin/courses`
- `/dashboard/agent-runs`
- `/dashboard/coaching/billing`
- `/dashboard/coaching/marketing`
- `/dashboard/coaching/progress`
- `/dashboard/coaching/resources`
- `/dashboard/coaching/session`
- `/dashboard/coaching/tradehall`
- `/dashboard/student/assessments`
- `/dashboard/student/business-coaching`
- `/dashboard/student/rpl`
- `/events/ccw-roadshow/checkin`
- `/events/ccw-roadshow/success`
- `/instructor`
- `/programs/owner-circle/success`
- `/register`
- `/reset-password`
- `/resources/government-restoration-panels`
- `/role-guides`
- `/role-guides/commercial-cleaning-contractors`
- `/role-guides/facility-managers`
- `/role-guides/healthcare-facilities`
- `/role-guides/insurance-claims-staff`
- `/role-guides/nsw-builders`
- `/role-guides/property-and-strata-managers`
- `/subscribe/success`
- `/tasks`
- `/teams/join`
- `/unsubscribe`
