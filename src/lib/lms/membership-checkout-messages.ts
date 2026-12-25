/**
 * User-facing copy when yearly membership checkout cannot start. Safe for client and server.
 * Stripe resolves the yearly price by lookup key `carsi_pro_annual` (see runbook Step A) —
 * operators do not paste a Price id into .env for the normal path.
 */

/** Feature flag off — same honest “coming soon” as WS0. */
export const MEMBERSHIP_FEATURE_OFF_DETAIL =
  'Yearly membership is not on sale yet. You can buy any course individually in the meantime.';

/** Signed-in buyer, flag on, but Stripe has no matching yearly Price yet. */
export const MEMBERSHIP_STRIPE_PRICE_NOT_READY_DETAIL =
  'Secure yearly membership checkout is not available yet. You can still purchase any course individually while we finish connecting billing.';

/** Generic transient failure (reservation, guard, network). */
export const MEMBERSHIP_CHECKOUT_TRY_AGAIN_DETAIL =
  'We could not start checkout just now. Please try again in a few minutes.';

/**
 * Shown only when the API includes `operator_hint` (development / non-production).
 * Names the Stripe Dashboard lookup key, not a `price_…` env var.
 */
export const MEMBERSHIP_OPERATOR_STRIPE_LOOKUP_HINT =
  'Stripe Test mode: create the CARSI Pro Annual yearly price (A$795 GST inclusive) and set its lookup key to carsi_pro_annual. See docs/runbooks/rana-stripe-connection.md Step A.';
