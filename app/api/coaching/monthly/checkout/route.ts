import { NextRequest, NextResponse } from 'next/server';

import { carsiCoachingMonthlyPath } from '@/lib/marketing/carsi-coaching-monthly';
import { getAppOrigin, getCheckoutReturnUrl } from '@/lib/server/app-url';
import { getSessionClaimsFromRequest } from '@/lib/server/auth-from-request';
import { coachingCheckoutDecisionFor } from '@/lib/server/carsi-coaching-checkout-guard';
import { coachingRateLimit } from '@/lib/server/carsi-coaching-input';
import { createCarsiCoachingMonthlyCheckoutSession } from '@/lib/server/carsi-coaching-monthly-checkout';
import { isCarsiCoachingMonthlyEnabled } from '@/lib/server/carsi-coaching-monthly-flag';

const UNAVAILABLE =
  'Business Coaching checkout is not available yet. Email support@carsi.com.au and we will get you started.';

const BLOCKED = {
  already_subscribed:
    'You already have a Business Coaching subscription. Open Billing in your coaching workspace to manage it.',
  payment_due:
    'You have a Business Coaching subscription with a payment outstanding. Update your card in Billing instead of subscribing again.',
};

export async function POST(request: NextRequest) {
  const claims = await getSessionClaimsFromRequest(request);
  if (!claims) {
    return NextResponse.json({ detail: 'Sign in to start Business Coaching.' }, { status: 401 });
  }

  if (!process.env.STRIPE_SECRET_KEY?.trim()) {
    console.error('[coaching/monthly/checkout] STRIPE_SECRET_KEY is not set');
    return NextResponse.json({ detail: UNAVAILABLE }, { status: 503 });
  }

  if (!isCarsiCoachingMonthlyEnabled()) {
    return NextResponse.json({ detail: UNAVAILABLE }, { status: 503 });
  }

  const limited = await coachingRateLimit('checkout', claims.sub);
  if (limited) return limited;

  const guard = await coachingCheckoutDecisionFor(claims.sub);
  if (!guard.allowed) {
    return guard.block === 'indeterminate'
      ? NextResponse.json(
          { detail: 'We could not check your coaching subscription. Please try again shortly.' },
          { status: 503 }
        )
      : NextResponse.json({ detail: BLOCKED[guard.block], code: guard.block }, { status: 409 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    success_url?: string;
    cancel_url?: string;
  };

  const origin = getAppOrigin(request);
  const success_url = getCheckoutReturnUrl(
    body.success_url,
    `${origin}${carsiCoachingMonthlyPath}/success?session_id={CHECKOUT_SESSION_ID}`
  );
  const cancel_url = getCheckoutReturnUrl(
    body.cancel_url,
    `${origin}${carsiCoachingMonthlyPath}?checkout=cancelled`
  );

  try {
    const session = await createCarsiCoachingMonthlyCheckoutSession({
      userId: claims.sub,
      contactEmail: claims.email ?? '',
      contactName: claims.full_name,
      appOrigin: origin,
      successUrl: success_url,
      cancelUrl: cancel_url,
    });
    return NextResponse.json({ checkout_url: session.checkout_url, url: session.checkout_url });
  } catch (error) {
    console.error('[coaching/monthly/checkout]', error);
    return NextResponse.json({ detail: UNAVAILABLE }, { status: 503 });
  }
}
