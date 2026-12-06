# Release verification (PX-P1-04 · UNI-3476)

**Linear:** [UNI-3476](https://linear.app/unite-group/issue/UNI-3476/improve-carsi-product-experience-coaching-conversion-release-quality)  
**Traceability:** `docs/product/UNI-3476-delivery-traceability.md`  
**Fast smoke (subset):** `docs/runbooks/product-excellence-smoke.md` · `npm run verify:product-excellence`  
**Evidence template:** `docs/templates/release-verification-record.md`

## Principle

**A passing build is not a verified release.** Verification = recorded SHA + automated evidence + manual staging pass + post-deploy read-only probes + approver sign-off.

Agents do **not** deploy, run production purchases, or mutate production data.

---

## Verification strategy

### Automated — pre-deploy (required on release candidate)

Run on the **exact commit** proposed for deploy (local or CI):

```bash
npm run prisma:generate   # when schema changed
npm run verify:release-candidate
```

Optional faster iteration:

```bash
npm run verify:release-candidate -- --skip-build
npm run verify:release-candidate -- --skip-lint
```

| Check | Command / step | What it proves |
| ----- | -------------- | -------------- |
| Type safety | `type-check` | TS compile |
| Lint | `eslint` (skippable) | Repo standards |
| Product excellence | `verify:product-excellence` | Journey helpers, coaching, enrol verify, live guard **self-tests** |
| Payment guards | `test:live-buy-path` + smoke’s courses guard tests | Money-path logic not vacuous |
| Auth / commerce slice | vitest auth, free enrol, Stripe webhook idempotency, contextual nav | Regression on login/enrol/webhook |
| Production build | `next build` (skippable locally if CI already built) | Ship bundle compiles |

Persist output:

```bash
VERIFY_ENVIRONMENT_URL=https://<staging-candidate> \
VERIFY_TEST_ROLES=anonymous,learner_smoke \
VERIFY_RECORD_PATH=docs/evidence/release-records/$(date +%F)-$(git rev-parse --short HEAD).json \
npm run verify:release-candidate
```

`release_ready` in the JSON artifact is always **`false`** until manual record completed.

### Automated — post-deploy (read-only on deployed URL)

After Phill deploys, against **that** URL (staging or production with approval):

```bash
curl -fsS "$BASE_URL/api/health"   # confirm sha / ok
BASE_URL="$BASE_URL" node scripts/verify-go-live-readiness.mjs
```

Optional live HTML guards (read-only GETs; **no purchases**):

```bash
CARSI_SITE="$BASE_URL" node scripts/check-live-buy-path.mjs
CARSI_SITE="$BASE_URL" node scripts/check-live-courses-money-path.mjs
```

CI also runs guard self-tests on schedule (`.github/workflows/live-buy-path-guard.yml`).

### Manual — staging (required)

Use **Stripe test mode** and synthetic accounts only. Complete every row in `docs/templates/release-verification-record.md`.

#### Manual staging checklist

**Public & catalogue**

| ID | Steps | Expected |
| -- | ----- | -------- |
| M-01 | `/` homepage | Hero CTAs, Training & pricing menu, no console errors |
| M-02 | `/courses` | Cards load; prices honest |
| M-03 | One course detail | Enrol CTA correct (free vs paid) |

**Auth**

| ID | Steps | Expected |
| -- | ----- | -------- |
| M-04 | Register test user | Welcome flow; confirm obeys GP-699 (button POST) |
| M-05 | Login / logout | Session cookie; return to login |

**Learning**

| ID | Steps | Expected |
| -- | ----- | -------- |
| M-06 | Free enrol → lesson 1 | Access granted |
| M-07 | Paid checkout (test card) | Webhook path; lesson access (**no live card**) |
| M-08 | Lesson player | Media/interactive loads |
| M-09 | Quiz submit | Score/feedback |
| M-10 | Reload dashboard | Progress persisted |

**Coaching & mobile**

| ID | Steps | Expected |
| -- | ----- | -------- |
| M-11 | `/ccw-training` or portal | Checkout or honest disabled; subscriber home if entitled |
| M-12 | 375px width | Public mobile menu + learner “More” + contextual nav explainers |

Legacy 30–45 min bundle (still valid): `product-excellence-smoke.md` money paths, role guides, coaching, trust items.

### Playwright / E2E (optional depth)

| Command | When |
| ------- | ---- |
| `npm run test:smoke` | Local against dev server |
| `npm run test:pg` | CI — paid buy-walk on PostgreSQL (GP-638) |
| `npm run test:e2e` | Broader journeys when DB + env configured |

E2E does **not** replace manual staging for UNI-3476 sign-off unless explicitly agreed and recorded.

---

## Before vs after deployment

| Phase | Required | Owner |
| ----- | -------- | ----- |
| **Before deploy** | `verify:release-candidate` on SHA; migration note; no open blocker | Engineering |
| **After deploy** | `/api/health` SHA; `verify-go-live-readiness`; manual spot-check of M-01, M-06, M-07 on deployed URL | Engineering + recorder |
| **Release** | Completed evidence template; Phill approval | Phill |

---

## Release gate criteria (`release_ready: yes`)

All must be true:

1. Recorded **full Git SHA** matches deployed `/api/health` (when exposed).
2. **Pre-deploy** automated record — all required steps **pass** (none skipped on final RC unless documented).
3. **Manual** checklist — every item **pass** or **N/A with reason** (never mark `not_run` as pass).
4. **Post-deploy** health/readiness — no unexpected 5xx on critical routes.
5. **No blocker** defects open for this release.
6. **Phill** approval on the verification record.

Coaching-specific ops gates remain in UNI-3476 handover (`CARSI_COACHING_BOOKING_URL`, analytics keys, etc.).

---

## UNI-3476 mapping

| UNI-3476 criterion | Verification hook |
| ------------------ | ----------------- |
| Single command | `verify:product-excellence` (in RC) + `verify:release-candidate` |
| Automated tests | RC script + CI |
| Manual browser | This checklist + template |
| Analytics | Manual M-11 + role-guide CTA step in product-excellence-smoke |

Update the verification log table in `UNI-3476-delivery-traceability.md` when closing a release.

---

## QA gaps (known)

| Gap | Mitigation |
| --- | ---------- |
| No dedicated staging hostname in repo | Record actual candidate URL each time |
| Full manual checklist not in CI | Template + Linear attachment |
| Production live guards | Read-only only; founder approval |
| `test:pg` not in default RC (slow) | CI E2E job |
| Visual regression | Manual screenshots in record |

---

## Related scripts

| Script | Purpose |
| ------ | ------- |
| `scripts/verify-release-candidate.mjs` | Pre-deploy bundle |
| `scripts/product-excellence-smoke.mjs` | Fast subset |
| `scripts/verify-go-live-readiness.mjs` | Post-deploy flags/pricing probes |
| `scripts/check-live-buy-path.mjs` | Live HTML money-path guard |