# P2 — Admin product experience and operational workflow audit

**Status:** Investigated; targeted UX improvements shipped (nav grouping, ops queue, segment deep-link fix).  
**Access model:** Binary LMS `admin` database role + `getAdminSessionOrNull()` on layout and API routes. No “restricted admin” persona in product code.

## 1. Admin route inventory

### Shell routes (`app/(admin)/admin/**`)

| Route | Module | Related API |
| --- | --- | --- |
| `/admin` | Overview / command board | (server `getAdminDashboardData`) |
| `/admin/users` | Learner directory | `GET/POST /api/admin/users/*`, enrollments, reset password |
| `/admin/users/[userId]` | Learner detail (progress, certs, actions) | enrollments, complete, quiz reset, certificate |
| `/admin/courses` | Course list / bulk | `GET/POST /api/admin/courses`, workflow, delivery-profile |
| `/admin/courses/new`, `[id]`, `edit`, `optimize` | Course authoring | optimize, upload |
| `/admin/discounts` | Promo codes | `/api/admin/discounts` |
| `/admin/yearly-membership` | Annual entitlements | `/api/admin/yearly-membership` |
| `/admin/unfulfilled-payments` | Payment reconciliation | `/api/admin/unfulfilled-payments` |
| `/admin/iicrc-cec`, `[id]` | CEC submissions | `/api/admin/iicrc-cec-submissions/*` |
| `/admin/practical-assessments`, `manage` | Practical assessment ops | `/api/admin/practical-assessments/*` |
| `/admin/contacts` | Contact inbox | `/api/admin/contacts`, reply, reply-drafts |
| `/admin/marketing` | Marketing email sends | `/api/admin/marketing-email` |
| `/admin/business-coaching` | Owner Circle | `/api/admin/business-coaching` |
| `/admin/coaching-chapters` | Coaching content | coaching APIs |
| `/admin/coaching-members` | Member workspace | member-workspace, onboarding-brief |
| `/admin/coaching-actions` | Approval queue | proposed-actions |
| `/admin/coaching-learning-paths` | Path editor | learning-path |
| `/admin/coaching-monthly-review` | Monthly review | monthly-review |
| `/admin/coaching-questions` | Coach Q&A | questions |
| `/admin/coaching-knowledge` | Corpus | corpus |
| `/admin/coaching-accountability` | Accountability | accountability |
| `/admin/ccw-roadshow` | Roadshow ops | ccw-roadshow/* |
| `/admin/ccw-roadshow/sign-ins` | Sign-in list | sign-ins |
| `/admin/analytics` | Reporting | `/api/admin/analytics/cohorts`, attribution |
| `/admin/retention` | Retention metrics (aggregate) | (server metrics query) |

### Related (not in shell nav)

| Route | Notes |
| --- | --- |
| `/ccw-training` | Public marketing; linked from shell (new tab). |
| `/dashboard/admin/courses` | Legacy/alternate course entry — prefer `/admin/courses`. |
| `POST /api/admin/login` | Admin cookie bootstrap (guarded). |

**Total top-level admin modules:** 24 nav destinations (+ sub-routes for users, courses, CEC, assessments).

## 2. Workflow analysis summary

Legend — **Friction:** L low / M medium / H high (steps × clarity × repetition).

| Module | Primary task | Typical steps | Friction | Filters / search | Empty / errors | Destructive guards | Server auth |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Overview | Triage revenue + learners | 1 → drill to Users | M (queues buried) | Period toggle | Attention cards clear | N/A | Layout + session |
| Users | Find learner, act | 2–4 (segment → row → detail) | M | Segments + search | Helpful empty row | Detail: confirm on reset/complete | APIs session |
| User detail | Enroll, cert, reset quiz | 3–6 | H (dense) | Per-enrollment | Toasts + blocking states | Dialogs + audit reason | Session |
| Courses | Publish / edit catalogue | 2–5 | M | List filters in client | Bulk delete dialog | Confirm delete | Session |
| Discounts / Yearly / Unfulfilled | Fix commerce edge cases | 2–4 | M | List-based | API error toasts | Limited deletes | Session |
| IICRC CEC | Process submissions | 2–5 | M | Status in client | Row-level errors | Notes, not mass delete | Session |
| Assessments | Review submissions | 3–5 | M | Queue filters | Queue empty copy | Submission state machine | Session |
| Contacts | Reply to leads | 3–5 (select → draft → send) | M | Status + SLA hints | Inbox zero state | Archive/trash patterns | Session + 422 detail |
| Marketing | Send operational email | 2–3 | L | N/A | Test guards | Send confirmation | Session |
| Coaching cluster (9 pages) | Run coaching program | 2–6 each | **H** (nav length, similar names) | Varies by page | Client-specific | Approval gates | Session |
| CCW Roadshow | Event check-in / provision | 4+ | M | Event-scoped | Ops toasts | Promote/provision confirm | Session |
| Analytics / Retention | Leadership metrics | 1–2 | L | Retention: none | Retention: alert banner | Read-only | Session re-check on retention |

### Cross-cutting findings

1. **Navigation:** 24 flat items caused “where do I go?” friction — especially coaching ops (10 items).
2. **Overview → Users:** Funnel links used `?segment=` but client state did not sync from URL (fixed).
3. **Operational queues** (contacts, payments, CEC, assessments, coaching approvals) were not grouped on overview.
4. **Permissions:** Single admin role; no partial admin UI — simplifies security, limits delegation.
5. **Users list cap:** Dashboard loads up to 2000 users — acceptable now; pagination at scale is a future need.
6. **Course delete / bulk delete:** Strong confirm dialogs — preserve.
7. **Instructor vs admin:** Review routes use separate matrix (`review-access-rules.ts`); not part of admin shell.

## 3. Highest-friction tasks (prioritised)

| Rank | Task | Why |
| --- | --- | --- |
| 1 | Coaching operations across 10 nav items | Same vocabulary; hard to memorise paths |
| 2 | Learner detail — force complete, quiz reset, cert | Many actions; audit reason required |
| 3 | Contact reply with AI draft + compliance | Multi-step; 422 wording errors |
| 4 | Unfulfilled payment reconciliation | Stripe + DB mental model |
| 5 | Course publish workflow + optimize | Split across list, editor, optimize route |

## 4. Improvements implemented (this pass)

| Change | Files | Effect |
| --- | --- | --- |
| Grouped sidebar (Command, Learners, Catalogue, …) | `admin-nav.ts`, `AdminShell.tsx`, `admin-nav-icons.ts` | Faster scan; coaching cluster labelled |
| Single nav source of truth + task strings | `admin-nav.ts` | Docs and future onboarding |
| **Operational queues** on overview | `AdminOpsQueue.tsx`, `AdminDashboardClient.tsx` | One-click to five inbox-style modules |
| **URL segment sync** on Users | `AdminUsersClient.tsx` | Overview funnel links apply filter immediately |
| Shared page header on Retention | `AdminPageHeader.tsx`, retention `page.tsx` | Consistent hierarchy |
| Regression tests | `admin-nav.test.ts` | Facility vs Courses active state; queue list |

**Explicitly not done:** Full admin redesign, role-based nav hiding, new bulk operations, or pagination rewrite for Users.

## 5. Security verification

| Check | Mechanism | Tests |
| --- | --- | --- |
| Admin panel gate | `getAdminSessionOrNull()` + LMS role `admin` in DB | `lms-admin-db-role-only.test.ts`, `admin-session-role-freshness.test.ts` |
| Demoted admin loses access | DB role re-read | `admin-cookie-current-role.test.ts` |
| Non-admin redirected | Layout → `/dashboard/student` | `admin-panel-access.test.ts` |
| API routes | `getAdminSessionOrNull()` early return 401 | Route-level tests (e.g. unfulfilled-payments, enrollments) |
| Review/moderation (separate) | `REVIEW_ACCESS` matrix | `review-admin-routes-matrix.test.ts` |

**Restricted administrator:** Not supported — only full admin vs non-admin. Unauthorized users see `AdminAccessDenied` or redirect.

**Automated regression (run before merge):**

```bash
npm run test:unit -- src/lib/admin/admin-nav.test.ts \
  src/lib/admin/admin-panel-access.test.ts \
  src/lib/admin/lms-admin-db-role-only.test.ts \
  src/components/admin/AdminShell.test.tsx
```

→ **PASS** (22 tests in nav/shell/access batch + role freshness suite as run locally).

## 6. Remaining opportunities (evidence-backed)

| Opportunity | Rationale |
| --- | --- |
| Coaching **sub-hub** page listing all 10 tools with status counts | Reduces repeated nav scanning |
| Users directory **server pagination** | Dashboard 2000-user cap |
| Queue **badges** on overview (open contacts, pending CEC) | Requires lightweight counts API |
| Standardise **AdminPageHeader** on remaining server pages | Retention pattern only so far |
| `buildIndustryMetadata`-style **canonical** N/A here | Admin routes `noindex` by policy if not already |
| Instructor-facing admin slices | Would need new role model — business decision |

## 7. Manual verification checklist

- [ ] Sign in as LMS admin → grouped nav renders; Coaching ops section scrolls on mobile sheet.
- [ ] Overview → Operational queues → Contacts, Unfulfilled, CEC, Assessments, Coaching approvals.
- [ ] Overview funnel “Not started” → Users with segment applied (chip highlighted).
- [ ] Sign in as student → `/admin` shows access denied or redirect (no learner PII).
- [ ] Course delete still requires dialog; bulk delete unchanged.