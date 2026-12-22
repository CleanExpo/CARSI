import type Stripe from 'stripe';
import { NextRequest, NextResponse } from 'next/server';

import {
  PARTNER_REF_COOKIE_NAME,
  PARTNER_REF_METADATA_KEY,
  parseReferralPartnerId,
} from '@/lib/partners/referral-partners';
import { parseUtmCookie, UTM_COOKIE_NAME } from '@/lib/analytics/utm-cookie';
import { getStripeClient } from '@/lib/api/stripe';
import {
  CEC_PACK_CHECKOUT_SOURCE,
  CEC_PACK_PATH,
  CEC_PACK_SUCCESS_PATH,
  currentCecPack,
} from '@/lib/cec-pack/pack';
import { analyticsConsentFromBody, analyticsConsentMetadata } from '@/lib/server/analytics-consent';
import { getAppOrigin } from '@/lib/server/app-url';
import { isCecRenewalPackEnabled } from '@/lib/server/cec-pack-flag';
import { cecPackClassesHeld } from '@/lib/server/cec-pack-fulfillment';
import { getCecPackOffer } from '@/lib/server/cec-pack-offer';
import {
  checkoutRequestIdempotencyKey,
  COURSE_CHECKOUT_MAX_NETWORK_RETRIES,
  createKeyedCheckoutSession,
} from '@/lib/server/checkout-idempotency';
import { prisma } from '@/lib/prisma';
import {
  getEntitlements,
  getOrgEntitlements,
  getTeamEntitlements,
} from '@/lib/server/entitlements';
import { readAttributionJourneyId, tryRecordAttributedStage } from '@/lib/server/event-attribution';
import { isActiveLearnerId } from '@/lib/server/guest-checkout';
import { captureServerError } from '@/lib/server/sentry';
import { resolveCurrentSessionCredential } from '@/lib/server/session-credential';

/**
 * POST /api/lms/cec-pack/checkout — open Stripe Checkout for the CARSI Renewal Pack.
 *
 * The browser sends nothing about price or classes; both come from the pack and the catalogue.
 * Sign-in is required, so the pack always lands on a known account. Never opens Stripe on doubt:
 * a pack that is not whole, a member who already has the classes, a buyer who already holds one,
 * or a lookup that fails are all refused before any charge.
 */
export async function POST(request: NextRequest) {
  if (!isCecRenewalPackEnabled()) {
    return NextResponse.json({ detail: 'Not found' }, { status: 404 });
  }
  const unavailable = (detail: string) => NextResponse.json({ detail }, { status: 503 });
  try {
    const credential = await resolveCurrentSessionCredential(request);
    if (credential.kind !== 'current') {
      return NextResponse.json(
        { detail: 'Sign in or create a free account to buy the pack.', code: 'sign_in_required' },
        { status: 401 }
      );
    }
    const { sub: studentId } = credential.claims;
    const email = credential.claims.email.trim();
    if (!email || !(await isActiveLearnerId(studentId))) {
      return NextResponse.json(
        {
          detail: 'Your session is no longer valid. Please sign in again.',
          code: 'inactive_account',
        },
        { status: 401 }
      );
    }

    const pack = currentCecPack();
    const offer = await getCecPackOffer(pack);
    if (!offer.available) {
      console.error('[cec-pack] refused checkout, pack not whole:', offer.reason);
      void captureServerError(new Error(`CEC pack unavailable: ${offer.reason}`), {
        route: '/api/lms/cec-pack/checkout',
      });
      return unavailable(
        'The pack is not available right now. You can still buy each class on its own.'
      );
    }

    // The entitlement checks answer "no membership" when they cannot read the database. That is
    // right for access but wrong for charging, so both tables are read here first: a failure
    // throws and stops the sale below.
    await Promise.all([
      prisma.lmsSubscription.findUnique({ where: { userId: studentId }, select: { status: true } }),
      prisma.lmsTeamMember.findFirst({ where: { userId: studentId }, select: { teamId: true } }),
    ]);
    const [membership, team, org] = await Promise.all([
      getEntitlements(studentId),
      getTeamEntitlements(studentId),
      getOrgEntitlements(studentId),
    ]);
    const orgCategory = org.hasActiveOrg ? org.entitledCategory?.trim() : undefined;
    if (
      membership.entitledCourseIds === 'ALL' ||
      team.entitledCourseIds === 'ALL' ||
      (orgCategory && offer.classes.some((c) => c.category?.trim() === orgCategory))
    ) {
      return NextResponse.json(
        {
          detail:
            'Your membership already covers these classes. Open any class page and enrol at no extra cost.',
          code: 'included_in_membership',
        },
        { status: 409 }
      );
    }
    const held = await cecPackClassesHeld(studentId, offer.courseIds);
    if (held.length > 0) {
      return NextResponse.json(
        {
          detail: `You already have ${held.length} of these classes, so the pack would charge you for ${held.length === 1 ? 'it' : 'them'} twice. Buy the others one at a time instead.`,
          code: 'already_holds_classes',
          held,
        },
        { status: 409 }
      );
    }

    if (!process.env.STRIPE_SECRET_KEY?.trim())
      return unavailable('Payments are not available right now.');

    const body = (await request.json().catch(() => ({}))) as { analytics_consent?: unknown };
    const partner = parseReferralPartnerId(request.cookies.get(PARTNER_REF_COOKIE_NAME)?.value);
    const journeyId = readAttributionJourneyId(request);
    const origin = getAppOrigin(request);
    const stripeRequest: Stripe.Checkout.SessionCreateParams = {
      mode: 'payment',
      // Card only (Apple Pay and Google Pay are cards). A bank debit clears days later through an
      // event the webhook does not handle, which would leave a paid buyer without classes.
      payment_method_types: ['card'],
      customer_email: email,
      success_url: `${origin}${CEC_PACK_SUCCESS_PATH}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}${CEC_PACK_PATH}`,
      metadata: {
        ...parseUtmCookie(request.cookies.get(UTM_COOKIE_NAME)?.value),
        ...(partner ? { [PARTNER_REF_METADATA_KEY]: partner } : {}),
        ...(journeyId ? { attribution_journey_id: journeyId } : {}),
        // Set last, so nothing read from a cookie can replace what decides fulfilment.
        source: CEC_PACK_CHECKOUT_SOURCE,
        course_slug: pack.id,
        purchase_mode: 'pack',
        student_id: studentId,
        ...analyticsConsentMetadata(analyticsConsentFromBody(body.analytics_consent)),
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'aud',
            unit_amount: offer.totalCents,
            product_data: {
              name: pack.name,
              description: `${offer.classes.length} online CARSI classes, ${pack.credits} CEC hours in total`,
            },
          },
        },
      ],
    };
    const session = await createKeyedCheckoutSession(
      getStripeClient(),
      stripeRequest,
      checkoutRequestIdempotencyKey('cec-pack', stripeRequest),
      { maxNetworkRetries: COURSE_CHECKOUT_MAX_NETWORK_RETRIES }
    );
    if (!session.url) throw new Error('NO_CHECKOUT_URL');
    await tryRecordAttributedStage(journeyId, 'checkout_started', {
      courseSlug: pack.id,
      revenueCents: offer.totalCents,
      currency: 'aud',
      transactionId: session.id,
    });
    return NextResponse.json({ checkout_url: session.url });
  } catch (error) {
    console.error('[cec-pack] checkout', error);
    void captureServerError(error, { route: '/api/lms/cec-pack/checkout' });
    return unavailable(
      'Could not start checkout just now. You have not been charged. Please try again shortly.'
    );
  }
}
