# Learner LMS journey — experience QA report

**Scope:** Authenticated learner path from registration through course completion and certificate.  
**Methods:** Code and test audit in-repo; alignment with `docs/runbooks/release-verification.md` manual rows M-04–M-10 and `product-excellence-smoke.md`.  
**Out of scope for this pass:** Changing assessment pass thresholds, CEC submission rules, or `requiredAssessmentsPassed` logic (GP-432 / accreditation).

**Browser verification:** Not executed in this agent session (no staging URL or `learner_smoke` credentials in workspace). Rows marked **Manual** require a human pass on the deployed candidate URL.

---

## 1. Executive summary

| Area | Verdict |
| --- | --- |
| Registration → login → dashboard | **Code-ready** — auth, confirm-email (GP-699), onboarding wizard gate, dashboard resume/journey wired. **Manual unverified.** |
| Course player → quiz → progress | **Strong** — server-side completion evidence (GP-432), quiz-only completion path, checkpoint flush before PATCH, optimistic UI rollback via `loadCurriculum()` on error. |
| Completion → certificate | **Correct on server** — `decideEnrollmentCompleted` requires lessons **and** `requiredAssessmentsPassed`; certificate redirect only when enrollment newly completes. **UX gap** when lessons are 100% but assessments block completion (see LMS-QA-003). |
| Mobile | **Partial** — lesson footer Margot clearance (GP-544), contextual nav at 375px in release checklist; learner shell not re-measured in browser here. |
| Regression (unit) | **52/52** targeted tests passed; **7/7** footer layout tests; **a11y suite failed to load** locally (missing `node_modules` dev install — LMS-QA-001). |

---

## 2. Journey coverage matrix

| Step | Primary surfaces | Persistence / rules | Automated evidence | Browser (staging) |
| --- | --- | --- | --- | --- |
| Registration | `(auth)/register`, `POST /api/auth/register` | User row; verification token emailed | `verify:product-excellence` (registration confirm) | **Manual** M-04 |
| Email confirmation | `/confirm-email`, `POST /api/auth/verify-email` | GP-699: link alone does not verify; button POST | Trust item in smoke runbook | **Manual** M-04 |
| First login | Session cookie, `GET /api/auth/me` | Fail-closed session (GP-760) | Auth route tests (CI) | **Manual** M-05 |
| First-login orientation | `OnboardingCheck` → `OnboardingWizard`; `shouldShowOnboardingWizard` blocks over lesson routes | `onboarding_completed` on profile | Wizard gate unit tests | **Manual** |
| Dashboard | `/dashboard`, `/dashboard/student`, `DashboardLearningSection`, `LearnerLearningJourneyPanel` | Resume via `GET /api/lms/learner/resume` | `learner-journey-personas.test.ts`, `learner-dashboard-completion.test.ts` | **Manual** M-10 |
| Course access | Enrol confirm, `/dashboard/learn/[slug]` | Prerequisite gate 403 on progress PATCH | `course-checkout-route`, prerequisite tests | **Manual** M-06–M-07 |
| Lesson 1 / navigation | `LearnCourseShell`, `LearnerCourseOutline`, `?lesson=` deep links | `lastAccessedLessonId`, scroll-to-top (GP-627) | `LessonPlayer.learner-ux.test.tsx` | **Manual** M-08 |
| Module structure | Module overview view, flat lesson order | Curriculum API | Shell + outline a11y tests (when deps installed) | **Manual** |
| Interactive content | Interactive hub + lesson resources; `interactive_progress` flush before complete | Server `INTERACTIVE_NOT_COMPLETE` 409 | `gp-432-completion-gate.test.ts` | **Manual** |
| Quiz | `QuizPlayer`, `submitQuiz` + `handleQuizContinue` | Pass required for lesson complete; `submissionLock` | GP-432 + quiz UX in shell | **Manual** M-09 |
| Quiz feedback | Result panel, `aria-live` / labelled feedback region | Attempt stored server-side | `QuizPlayer` a11y tests | **Manual** |
| Mark complete / progress | `PATCH /api/lms/lessons/[lessonId]/progress` | Evidence assertion in `enrollment-service` | `gp-432-completion-gate.test.ts` | **Manual** M-10 |
| Resume | Dashboard CTAs + journey resume nudge | DB-backed resume snapshot | Journey persona tests | **Manual** M-10 |
| Course completion | Enrollment sync under row lock | Lessons + required assessments | `learner-dashboard-completion.test.ts` (GP-769) | **Manual** |
| Certificate | Redirect to `/dashboard/credentials/[enrollmentId]?completed=1` | `certificateIssuedAt` after gated completion | Milestone tests (no fake cert without status) | **Manual** |
| Certificate library | `/dashboard/student/credentials` | PDF via `/api/lms/credentials/*` | Credential wording tests | **Manual** |

---

## 3. Edge-case behaviour (code review)

| Scenario | Expected behaviour | Implementation notes | Verified |
| --- | --- | --- | --- |
| Expired session | 401 on API; refresh once via `POST /api/auth/refresh`; redirect to `/login` only on protected prefixes | `src/lib/api/client.ts`, learn shell uses `singleLearnerRequest` (no auto-refresh on progress PATCH) | Code |
| Refresh during lesson | `?lesson=` restored from URL; curriculum reload | `LearnCourseShell` query sync | Code |
| Network interruption | `ApiClientError` / `CheckpointRequestError` → user message; `loadCurriculum()` on complete failure | `toggleComplete` catch | Code |
| Duplicate quiz submit | `submissionLock` ref blocks re-entry | `LearnCourseShell.tsx` | Code |
| Incomplete quiz | Fail → re-open attempt; no `toggleComplete(true)` | `handleQuizContinue` | Code |
| Failed quiz | Same | Same | Code |
| Mark complete without pass | 409 `quiz_not_passed` / `interactive_not_complete` with server copy | `progress/route.ts`, `LessonCompletionEvidenceError` | Code + GP-432 tests |
| Previously completed lesson | Toggle can un-complete; server re-syncs enrollment | `patchLessonProgress` | GP-432 tests |
| Returning learner (14d+) | Welcome-back headline when resume nudge applies | `pickReturningFocus` | Persona tests |
| All lessons done, assessments not | Enrollment stays `active`; dashboard `all_lessons_complete` true, not `completed` | GP-769 | Unit test |
| Course complete | Router push to credentials only if **new** course completion in optimistic update | `certificateEnrollmentId` branch | Code |
| Missing content / 404 lesson | 404 on progress | API route | Code |
| Slow loading | 30s API timeout; 15s learner PATCH timeout | `client.ts`, `singleLearnerRequest` | Code |
| Revoked enrolment | 403 on progress; sticky revocation on sync | `EnrollmentLockRefusal` | GP-432 tests |
| Prerequisite not met | 403 on progress with prerequisite body | `findEnrolledCoursePrerequisiteBlock` | Prereq tests |

---

## 4. Defects and findings

| ID | Severity | Finding | Recommendation |
| --- | --- | --- | --- |
| **LMS-QA-001** | P2 (CI/local) | `learner-player.a11y.test.tsx` fails when `@testing-library/react` is not installed in `node_modules` (declared in `package.json` devDependencies). | Ensure `npm ci` on CI/dev; include file in LMS regression batch after install. |
| **LMS-QA-002** | — | None observed in code review for completion evidence or quiz lock (GP-432 covered by tests). | Keep GP-432 suite in release candidate. |
| **LMS-QA-003** | P3 (UX) | Learners with **100% lesson progress** but enrollment still **active** (assessment gate) see **“100% complete”** on course cards (`EnrolledCourseList`) without explaining that a final assessment or practical is still required. Server semantics are correct (`learner-dashboard-completion.test.ts`); copy does not distinguish “lessons done” vs “course credentialed”. | Add honest secondary line when `all_lessons_complete && status !== 'completed'` (e.g. “Finish required assessments to complete the course”) — **copy-only**, no rule change. |
| **LMS-QA-004** | P3 (UX) | `OnboardingLearnerDashboard` can show “Certificate ready” at 100% module ring before server `completed` status if used without `certificateEligible={false}` on assessment-heavy programs. Enterprise onboarding currently omits the prop (defaults eligible). | Pass `certificateEligible` from server summary where assessments exist; or base ring message on `enrollment_status === 'completed'`. |
| **LMS-QA-005** | P2 (process) | Full journey **not manually** exercised on staging in this pass. | Execute M-04–M-10 + mobile M-12 on candidate URL; record in `docs/templates/release-verification-record.md`. |

---

## 5. UX improvements (friction reduction)

| Priority | Item | Status |
| --- | --- | --- |
| P0 | Completion errors show API `detail` (“Pass the quiz…”, “Complete the interactive practice…”) | **Shipped** — `CheckpointRequestError` / `toggleComplete` |
| P0 | Quiz pass is the only path to mark quiz lessons complete | **Shipped** — `handleQuizContinue` |
| P0 | Lesson footer not covered by Margot launcher | **Shipped** — `LessonFooterNav` + globals.css hook (GP-544) |
| P1 | Resume / returning learner on dashboard | **Shipped** — P3 journey (`docs/specs/p3-learner-personalisation.md`) |
| P1 | Progress bar accessible name on enrolled list | **Shipped** — P3 interaction polish |
| P2 | Assessment-pending state on dashboard cards | **Open** — LMS-QA-003 |
| P2 | Onboarding enterprise cert messaging vs server status | **Open** — LMS-QA-004 |
| P3 | Optional: map 409 `code` to help link (quiz vs interactive) when `detail` empty | Low risk; server always sends `detail` today |

No assessment thresholds or CEC rules were modified.

---

## 6. Regression results (this environment)

Command:

```bash
npm run test:unit -- \
  src/lib/server/gp-432-completion-gate.test.ts \
  src/components/lms/LessonPlayer.learner-ux.test.tsx \
  src/lib/lms/learner-journey-personas.test.ts \
  src/lib/server/learner-dashboard-completion.test.ts \
  src/components/lms/LessonFooterNav.test.tsx
```

| Suite | Result |
| --- | --- |
| `gp-432-completion-gate.test.ts` | Pass |
| `LessonPlayer.learner-ux.test.tsx` | Pass |
| `learner-journey-personas.test.ts` | Pass |
| `learner-dashboard-completion.test.ts` | Pass |
| `LessonFooterNav.test.tsx` | Pass (7) |
| `learner-player.a11y.test.tsx` | **Not run** (import resolve — LMS-QA-001) |

**Total:** 52 tests passed in executed files.

Broader gate (when preparing release): `npm run verify:product-excellence` and, with DB, `npm run test:pg` (paid buy-walk).

---

## 7. Accessibility findings

| Control | Finding | Evidence |
| --- | --- | --- |
| Course outline | Completed state in accessible name, not icon-only | `learner-player.a11y.test.tsx` (intended) |
| Quiz navigator | `aria-label` per question; `aria-current` on step | `QuizPlayer.tsx` |
| Quiz feedback | `aria-labelledby` on feedback section; polite live regions | `QuizPlayer.tsx` |
| Lesson footer errors | `role="alert"` on completion error | `LessonFooterNav.tsx` |
| Enrolled progress | Progressbar semantics (P3) | `EnrolledCourseList` |

**Gap:** Re-run `learner-player.a11y.test.tsx` after `npm ci` on a machine with devDependencies. Target for learn flows remains AAA on enrol/learn per `docs/governance/DECISIONS.md` #7 (open organisation-wide).

---

## 8. Staging verification playbook (human)

Use **Stripe test mode** and role label `learner_smoke` only in evidence records (no passwords in docs).

| Persona | Setup | Steps |
| --- | --- | --- |
| New stranger | Register via free course CTA | M-04 confirm → M-06 lesson 1 → onboarding wizard skip/complete |
| Active learner | Partial progress in one course | Dashboard resume → lesson deep link → refresh → progress unchanged |
| Quiz learner | Course with graded quiz lesson | Fail once → pass → auto-advance; try “Mark complete” before pass (expect 409 message) |
| Interactive pilot | WDRF Module 3 pilot lesson | Complete activities → mark complete; skip activities (expect interactive 409) |
| Near-complete | All lessons done, one assessment outstanding | Confirm dashboard shows active + 100% lessons; no certificate milestone until `completed` |
| Completed | Fully gated course | Certificate redirect + credentials PDF |
| Mobile 375px | Same as M-12 | Footer actions clear of Margot; contextual nav usable |

Desktop and mobile both required per original brief.

---

## 9. Remaining gaps

1. **End-to-end browser matrix** on staging (LMS-QA-005).  
2. **A11y suite install** on CI/dev (LMS-QA-001).  
3. **Assessment-pending UX copy** (LMS-QA-003, LMS-QA-004).  
4. **Playwright depth:** optional `npm run test:e2e` / `test:smoke` when DB and dev server available — does not replace M-06–M-10 without explicit sign-off.  
5. **Upstream proxy mode:** progress PATCH returns 503 when `getUpstreamBaseUrl()` set with learner header — document for split-stack envs only.

---

## 10. Key code references

| Concern | Location |
| --- | --- |
| Completion evidence | `src/lib/server/enrollment-service.ts` — `assertLessonCompletionEvidence`, `requiredAssessmentsPassed` |
| Progress API | `app/api/lms/lessons/[lessonId]/progress/route.ts` |
| Learn shell | `src/components/lms/LearnCourseShell.tsx` |
| Dashboard truth (GP-769) | `src/lib/server/learner-dashboard-data.ts`, `learner-dashboard-completion.test.ts` |
| Journey nudges | `src/lib/lms/learner-journey-insights.ts`, `getLearnerLearningJourney` |
| Resume API | `app/api/lms/learner/resume/route.ts` |
| Onboarding gate | `src/components/lms/OnboardingCheck.tsx` |

---

**Document status:** QA report complete for engineering handoff; manual staging sign-off pending per §8.