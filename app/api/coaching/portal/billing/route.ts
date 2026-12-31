import { NextRequest, NextResponse } from 'next/server';

import { createPortalSession } from '@/lib/api/stripe';
import { carsiCoachingPortalPath } from '@/lib/marketing/carsi-coaching-program';
import { getAppOrigin, getCheckoutReturnUrl } from '@/lib/server/app-url';
import { getSessionClaimsFromRequest } from '@/lib/server/auth-from-request';
import { getCoachingPortalRowForUser } from '@/lib/server/carsi-coaching-subscription-store';

export async function POST(request: NextRequest) {
  const claims = await getSessionClaimsFromRequest(request);
  if (!claims) {
    return NextResponse.json({ detail: 'Sign in to manage billing.' }, { status: 401 });
  }

  if (!process.env.STRIPE_SECRET_KEY?.trim()) {
    return NextResponse.json(
      { detail: 'Billing is not available right now. Email support@carsi.com.au.' },
      { status: 503 }
    );
  }

  const row = await getCoachingPortalRowForUser(claims.sub);
  if (!row) {
    return NextResponse.json({ detail: 'No coaching subscription to manage.' }, { status: 403 });
  }

  // Deliberately not limited to members with access. Someone whose card failed has lost access,
  // and this page is the only place they can fix the card. It only ever opens their own customer.

  const stripeCustomerId = row.stripeCustomerId?.trim();
  if (!stripeCustomerId) {
    return NextResponse.json(
      { detail: 'Billing is not linked yet. Email support@carsi.com.au.' },
      { status: 404 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as { return_url?: string };
  const origin = getAppOrigin(request);
  const return_url = getCheckoutReturnUrl(
    body.return_url,
    `${origin}${carsiCoachingPortalPath}/billing`
  );

  try {
    const session = await createPortalSession({
      customer: stripeCustomerId,
      return_url,
    });
    if (!session.url) {
      return NextResponse.json({ detail: 'Failed to open billing portal.' }, { status: 500 });
    }
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error('[coaching/portal/billing]', error);
    return NextResponse.json({ detail: 'Failed to open billing portal.' }, { status: 500 });
  }
}
