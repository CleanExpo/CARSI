# P3 — Intelligent learner personalisation and learning experience

**Status:** Extended existing Smart Learning journey (no new parallel recommender).  
**Entry points:** `/dashboard` (`DashboardLearningSection`), course shell (`LearnerLearningJourneyPanel`), `/api/lms/recommendations/learning-journey`.

## 1. Investigation summary

| Capability | Location | Data used |
| --- | --- | --- |
| Smart learning panel | `LearnerLearningJourneyPanel` | Journey API payload |
| Journey assembly | `getLearnerLearningJourney` | Enrollments, lesson progress, quiz attempts, pathways, renewal suggestions, interactive progress |
| Insights (pure) | `learner-journey-insights.ts` | Same shapes; unit-tested |
| Continue learning hero | `DashboardLearningSection` + `getResumeSnapshotForStudent` | `lastAccessedLessonId`, lesson progress |
| Contextual nav | `LearnerContextualNavBlock` | Team/pathway entitlements API |
| Renewal / catalogue recs | `getNextCourseRecommendationsForStudent` | CEC cycle, completed courses, interests |
| Pathways | `resolveDbPathwayNext` → fallback `PATHWAY_AFTER` | Published `lmsLearningPathway` + discipline heuristics |
| Skill gaps | Quiz attempts (`passed`, `score_percent`) | Links to lesson when mappable |
| Activity nudges | Next incomplete lesson, interactive pilots | `interactive_progress` JSON on lesson row |
| Analytics | `data-carsi-context=learner-journey:*` | Clicks on nudges, gaps, pathway, recommendations |

**Not used:** Generative AI for recommendations; third-party behavioural profiling.

## 2. Recommendation strategy

| Signal | Output | Explanation shown to learner |
| --- | --- | --- |
| Last opened lesson (incomplete) | **Resume** nudge | Cites last opened lesson and course title |
| ≥14 days since lesson activity | **Welcome back** headline | Days derived from `lastAccessedAt` on progress rows |
| Next incomplete lesson in order | Continue / quiz / interactive nudge | Type-specific copy (no AI) |
| Quiz &lt; 80% or not passed | Skill gap | Score % + revisit reason |
| Completed discipline / pathway progress | Pathway next course | DB pathway title or discipline heuristic |
| Renewal / catalogue logic | `course_recommendations` | Reasons from `renewal-summary` (unchanged) |
| `certificateIssuedAt` / `completedAt` + status | **Milestone** (120-day window) | States fact from enrolment record |
| No enrollments | `LearnerJourneyEmptyGuidance` | Directs to catalogue + pathways only |

**Priority (headline):** Returning → skill gaps → interactive → pathway → generic continue.

## 3. Implemented in this pass (P3)

| Feature | Change |
| --- | --- |
| Resume nudge | `buildResumeNudge` + `ResumeLessonRow` from `lastAccessedLessonId` when lesson not complete |
| Returning learner | `pickReturningFocus` + headline |
| Milestones | `buildLearnerMilestones` — certificate & completed status only from DB timestamps |
| Dashboard recommendations | Journey panel shows up to 2 renewal/catalogue items (was sidebar-only) |
| New learner empty state | `LearnerJourneyEmptyGuidance` on home when zero enrollments |
| Persona tests | `learner-journey-personas.test.ts` |

## 4. Data dependencies

- `lmsEnrollment`: status, `lastAccessedLessonId`, `completedAt`, `certificateIssuedAt`
- `lmsLessonProgress`: `completed`, `lastAccessedAt`, `interactiveProgress`
- `lmsQuizAttempt`: scores (non-voided)
- `lmsLearningPathway` + courses (published)
- `lmsCourse`: slug, discipline, publish flags
- Renewal summary service for catalogue suggestions

## 5. Privacy and permissions

- API route requires authenticated learner session (`getLearnerLearningJourney(userId)` only for `claims.sub`).
- Journey returns **only the requesting user's** data; no cross-learner leakage.
- Milestones never invent badges — empty if timestamps/status absent.
- Focus `?course=` slug validated against enrollments (`resolveFocusCourseSlug`).

## 6. Verification

```bash
npm run test:unit -- \
  src/lib/lms/learner-journey-insights.test.ts \
  src/lib/lms/learner-journey-query.test.ts \
  src/lib/lms/learner-journey-content.test.ts \
  src/lib/lms/learner-journey-personas.test.ts
```

| Persona | Expected |
| --- | --- |
| New learner (no enrollments) | Empty journey; home shows `LearnerJourneyEmptyGuidance` |
| Active learner | Resume and/or next-lesson nudges |
| Returning (14+ days idle) | Welcome back headline + resume reason |
| Incomplete progress | Nudges + optional skill gaps |
| Completed + cert | Milestone cards within 120 days |
| All courses complete, no gaps | Pathway / recommendations may still populate |

## 7. Remaining opportunities

- Deduplicate **Continue hero** vs **resume nudge** messaging when both show same lesson.
- Pathway chip in `LearnerContextualNavBlock` when user is on a published pathway.
- Queue counts optional — not required for personalised steps.
- Server-side pagination if enrollments exceed practical journey scan (currently per-enrollment curriculum walk).