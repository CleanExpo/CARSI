# Learner lifecycle nudges (email + in-app)

**Status:** P0 on `main` — cron + in-app; emails behind `CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED=true`.

## Milestones

| Milestone   | When                                  | Dedupe key                                          | Email class |
| ----------- | ------------------------------------- | --------------------------------------------------- | ----------- |
| Not started | Enrolled 48h+, no lesson access       | `learner:not_started:{enrollmentId}`                | Service     |
| Stalled     | 7+ idle days after first access       | `learner:stalled:{enrollmentId}:{lastActivityDate}` | Service     |
| Complete    | `firstCompletedAt` in lookback window | `learner:complete:{enrollmentId}`                   | Service     |

## Flags

- `CARSI_LEARNER_LIFECYCLE_NUDGES_ENABLED` — default on; set `false` to no-op cron body.
- `CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED` — must be `true` to send mail (after dry-run in staging).
- `CARSI_LEARNER_LIFECYCLE_MAX_ENROLLMENT_DAYS` — default **120**; not-started and stalled nudges skip older enrollments (Phill UNI-3476, before re-enabling the GitHub workflow).
- `CARSI_LEARNER_LIFECYCLE_PER_RUN_CAP` — default **50** per milestone per run for not-started and stalled (separate counters).

## Opt-in

- `resumeReminderOptIn === 'none'` → in-app only.
- `emailOptOut` does **not** suppress these (course access / completion).

## Ops

```bash
# Dry run — counts only, no notifications written
curl -fsS -H "Authorization: Bearer $CRON_SECRET" \
  "$ORIGIN/api/cron/learner-lifecycle-nudges?dryRun=true"

curl -fsS -H "Authorization: Bearer $CRON_SECRET" \
  "$ORIGIN/api/cron/learner-lifecycle-nudges"
```

Runbook: `docs/runbooks/learner-lifecycle-nudges.md`

**Immediate completion:** `syncEnrollmentCompletion` calls `notifyEnrollmentCourseComplete` when a learner newly completes (same dedupe as cron).

**Linear:** Attach to product excellence / learner engagement epic when opened.
