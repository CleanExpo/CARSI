# Runbook — Membership golden path (WS1-E1)

**Goal:** Prove **A$795/year** membership end to end: checkout → webhook → `lms_subscriptions` → per-course enrol → lesson → quiz → certificate. Safe on Stripe **test mode** and a **local/disposable** Postgres only.

**Automated proof (CI):** `src/lib/server/membership-golden-path.pg.test.ts` in `npm run test:pg`.

**Manual proof (your machine):** follow the short steps below.

---

## Prerequisites

| Item           | Value                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------ |
| Postgres       | Running; `DATABASE_URL` in `.env`                                                                |
| Stripe         | **Test mode** `sk_test_…` in `.env`                                                              |
| Webhook secret | `STRIPE_WEBHOOK_SECRET=whsec_…` (from Stripe CLI or Dashboard endpoint)                          |
| Yearly price   | Stripe lookup key **`carsi_pro_annual`** (`npm run membership:stripe-ensure-price` in Test mode) |
| Flag           | `SUBSCRIPTIONS_ENABLED=true` in `.env`                                                           |
| JWT            | `JWT_SECRET` at least 32 characters (avoids dev warnings)                                        |

Restart `npm run dev` after changing `.env`.

---

## Short manual test (about 10 minutes)

1. **Stripe CLI (optional but recommended)** — in a second terminal:

   ```bash
   stripe listen --forward-to localhost:3000/api/lms/webhooks/stripe
   ```

   Copy the `whsec_…` into `.env` as `STRIPE_WEBHOOK_SECRET` and restart the dev server.

2. **Register** — open  
   `http://localhost:3000/register?next=/membership/enrol`  
   and create a test account.

3. **Start membership** — on `/membership/enrol`, click **Start yearly membership** (or equivalent CTA).  
   At Stripe Checkout use card **`4242 4242 4242 4242`**, any future expiry, any CVC.

4. **Webhook / database** — in the Stripe CLI or Dashboard you should see `customer.subscription.created` (often `trialing` first). Confirm a row exists:

   ```sql
   SELECT status, plan, current_period_end
   FROM lms_subscriptions
   WHERE user_id = (SELECT id FROM lms_users WHERE lower(email) = lower('YOUR_EMAIL'));
   ```

5. **Status API** — while signed in, open  
   `/api/lms/subscription/status`  
   Expect `has_subscription: true` and `status` of `trialing` or `active`.

6. **Enrol a paid course** — open any published paid course → **Enrol free with membership** (wording may vary). You should land on the first lesson with **no second charge**.

7. **Complete and certify** — finish lessons, pass the course quiz if required, then open **Credentials** (or check `certificate_issued_at` on the enrolment).

8. **Automated suite (local)** — only on a **throwaway** database:
   ```bash
   CARSI_PG_DISPOSABLE=1 DATABASE_URL="postgresql://…" npm run test:pg -- src/lib/server/membership-golden-path.pg.test.ts
   ```

---

## Test Clock (lapse without waiting a year)

Use when you need **past_due → grace → lapsed** behaviour:

```bash
npm run membership:stripe-test-clock -- --help
```

Requires `sk_test_…` only (script refuses live keys). See also Step D in [rana-stripe-connection.md](./rana-stripe-connection.md).

---

## Evidence checklist

| Step     | Pass criteria                                                      |
| -------- | ------------------------------------------------------------------ |
| Checkout | Stripe session completes; user returns to CARSI success URL        |
| Webhook  | `200` from `/api/lms/webhooks/stripe`; one `lms_subscriptions` row |
| Replay   | Re-sending the same event id → `duplicate`, no second row          |
| Enrol    | `POST /api/lms/subscription/enroll` → `200` while entitled         |
| Lapsed   | After period end + 7 days (or Test Clock) → `403` with renew hint  |
| Progress | Existing enrolments and certificates **unchanged** after lapse     |
