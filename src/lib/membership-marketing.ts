/**
 * Public marketing URLs and labels for the individual yearly membership.
 * Use these everywhere users see a link — avoid exposing "/subscribe" in UI copy.
 */

/** Canonical marketing landing (hero, plan, FAQs below). */
export const YEARLY_MEMBERSHIP_HREF = '/membership';

/** Anchor on the marketing page for the pricing card / checkout block. */
export const YEARLY_MEMBERSHIP_PLAN_HREF = '/membership#membership-plan';

/** Signed-in or campaign checkout surface (Stripe CTA). */
export const YEARLY_MEMBERSHIP_ENROL_HREF = '/membership/enrol';

/** Primary nav / button label. */
export const YEARLY_MEMBERSHIP_NAV_LABEL = 'Yearly membership';

/** Shorter label for compact UI (footer chips, menus). */
export const YEARLY_MEMBERSHIP_SHORT_LABEL = 'Membership';

/** Hero and pricing-card CTA when subscriptions are live. */
export const YEARLY_MEMBERSHIP_EXPLORE_CTA = 'Explore yearly membership';

/** Pricing tier CTA when buyer is ready to start checkout from pricing grid. */
export const YEARLY_MEMBERSHIP_START_CTA = 'Start yearly membership';

/** Legacy path — keep for redirects and checkout resume only. */
export const YEARLY_MEMBERSHIP_LEGACY_HREF = '/subscribe';

export const YEARLY_MEMBERSHIP_CANONICAL_URL = 'https://carsi.com.au/membership';

/** Stripe Checkout success landing (session_id appended by Stripe). */
export const YEARLY_MEMBERSHIP_CHECKOUT_SUCCESS_PATH = '/subscribe/success';

/** Signed-in yearly member dashboard (Member HQ). */
export const YEARLY_MEMBERSHIP_MEMBER_HQ = '/dashboard/membership';

/** Post-checkout CTA from `/subscribe/success` — learner home dashboard (not Member HQ deep link). */
export const YEARLY_MEMBERSHIP_POST_CHECKOUT_DASHBOARD = '/dashboard';
