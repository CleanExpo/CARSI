# Release verification record

**Linear:** [UNI-3476](https://linear.app/unite-group/issue/UNI-3476/improve-carsi-product-experience-coaching-conversion-release-quality)

> Copy this file per release: `docs/evidence/release-records/YYYY-MM-DD-<short-sha>.md`  
> Do **not** store passwords or API keys. Use role labels only (e.g. `learner_smoke`, `coach_subscriber_test`).

## Identity

| Field | Value |
| ----- | ----- |
| **Record date** (Australia/Sydney) | |
| **Git SHA** (full) | |
| **Git branch** | |
| **Candidate environment URL** | (staging or pre-prod — not required for local-only RC) |
| **Deploy target** | (e.g. DigitalOcean production — deploy performed by Phill) |
| **Recorder** | |
| **Release approver** | Phill (required for `release_ready: yes`) |

## Test accounts (roles only — no credentials)

| Role | Identifier (email prefix / fixture name) | Notes |
| ---- | ---------------------------------------- | ----- |
| Anonymous | | |
| New registrant | | |
| Learner (free) | | |
| Learner (paid) | | |
| Coaching subscriber | | |
| Admin | | |

## Automated pre-deploy (engineering)

Command:

```bash
VERIFY_ENVIRONMENT_URL=https://<candidate> \
VERIFY_TEST_ROLES=anonymous,learner_smoke \
VERIFY_RECORD_PATH=docs/evidence/release-records/<file>.json \
npm run verify:release-candidate
```

| Step | Result (pass/fail/skip) | Evidence (CI link / log path) |
| ---- | ----------------------- | ----------------------------- |
| type-check | | |
| eslint | | |
| verify:product-excellence | | |
| payment guard self-tests | | |
| auth + commerce vitest slice | | |
| production build | | |

## Automated post-deploy (read-only)

| Step | Command | Result | Notes |
| ---- | ------- | ------ | ----- |
| Health + build id | `curl -fsS <url>/api/health` | | SHA must match candidate |
| Go-live readiness | `BASE_URL=<url> node scripts/verify-go-live-readiness.mjs` | | No checkout POST that charges |
| Live buy-path guard | `CARSI_SITE=<url> node scripts/check-live-buy-path.mjs` | | Optional; production needs approval |
| Live courses money-path | `CARSI_SITE=<url> node scripts/check-live-courses-money-path.mjs` | | Optional |

## Manual staging checklist

See `docs/runbooks/release-verification.md#manual-staging-checklist`.

| # | Scenario | Pass/fail | Screenshot / note |
| - | -------- | --------- | ----------------- |
| M-01 | Public homepage | | |
| M-02 | Course catalogue | | |
| M-03 | Course detail | | |
| M-04 | Registration | | |
| M-05 | Login | | |
| M-06 | Free enrolment → lesson 1 | | |
| M-07 | Paid checkout (Stripe **test** mode only) | | |
| M-08 | Lesson player | | |
| M-09 | Quiz submission | | |
| M-10 | Progress persists after reload | | |
| M-11 | Coaching journey / locked state | | |
| M-12 | Mobile navigation (public + learner) | | |

## Failures and owners

| ID | Severity | Description | Owner | Status |
| -- | -------- | ----------- | ----- | ------ |
| | | | | |

## Release readiness

| Criterion | Met? |
| --------- | ---- |
| All **required** pre-deploy automated steps pass on recorded SHA | |
| Post-deploy health SHA matches candidate | |
| Manual checklist complete (no `not_run` marked pass) | |
| No open **blocker** defects | |
| Phill approval recorded | |

**`release_ready`:** `no` / `yes` (yes only when all rows above are satisfied)

## Notes

-