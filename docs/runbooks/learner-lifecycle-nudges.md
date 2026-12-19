# Learner lifecycle nudges

Spec: `docs/specs/learner-lifecycle-emails.md`

## Routes

- **Cron:** `GET /api/cron/learner-lifecycle-nudges` (`Authorization: Bearer $CRON_SECRET`)
- **Dry run (no writes):** append `?dryRun=true` — returns `would_dispatch` counts only

## Flags (DigitalOcean)

| Variable | Effect |
| -------- | ------ |
| `CARSI_LEARNER_LIFECYCLE_NUDGES_ENABLED=false` | Cron no-op (default enabled) |
| `CARSI_LEARNER_LIFECYCLE_EMAILS_ENABLED=true` | Send branded mail on fresh in-app creates |

## Verify locally

```bash
npm run verify:product-excellence
export CRON_SECRET=…
curl -fsS -H "Authorization: Bearer $CRON_SECRET" \
  "http://localhost:3000/api/cron/learner-lifecycle-nudges?dryRun=true"
```

## Completion

New completions fire `notifyEnrollmentCourseComplete` from `syncEnrollmentCompletion` immediately (in-app + optional email). The daily cron still backfills completions within the lookback window.

## Schedule

`.github/workflows/notifications-learner-lifecycle.yml` — 09:30 UTC daily.