import { NextRequest, NextResponse } from 'next/server';

import { getStripeClient } from '@/lib/api/stripe';
import { cecPackFromSession } from '@/lib/cec-pack/pack';
import { getAppOrigin } from '@/lib/server/app-url';
import { fulfilCecPack } from '@/lib/server/cec-pack-fulfillment';
import {
  markUnfulfilledPaymentResolved,
  PAYMENT_REVERSED,
  PAYMENT_REVERSED_BODY,
} from '@/lib/server/payment-integrity-ledger';
import { captureServerError } from '@/lib/server/sentry';
import { resolveCurrentSessionCredential } from '@/lib/server/session-credential';

/**
 * POST /api/lms/cec-pack/confirm — body `{ session_id }`. The success page calls this so a buyer
 * does not wait on the webhook. Only the account that opened the checkout can confirm it, and only
 * once Stripe says it is paid. Safe beside the webhook and safe to repeat.
 */
export async function POST(request: NextRequest) {
  const credential = await resolveCurrentSessionCredential(request);
  if (credential.kind !== 'current')
    return NextResponse.json({ detail: 'Unauthorized' }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { session_id?: unknown } | null;
  const sessionId = typeof body?.session_id === 'string' ? body.session_id.trim() : '';
  if (!/^cs_[A-Za-z0-9_]{5,250}$/.test(sessionId)) {
    return NextResponse.json({ detail: 'session_id required' }, { status: 400 });
  }
  try {
    const session = await getStripeClient().checkout.sessions.retrieve(sessionId);
    const pack = cecPackFromSession(session.metadata);
    // One answer for "not a pack" and "not yours", so an id cannot be tested for whose it is.
    if (!pack || session.metadata?.student_id !== credential.claims.sub) {
      return NextResponse.json({ detail: 'Checkout not found' }, { status: 404 });
    }
    if (session.payment_status !== 'paid') {
      return NextResponse.json({ detail: 'Payment not completed' }, { status: 409 });
    }
    const done = await fulfilCecPack({
      pack,
      claims: credential.claims,
      session,
      appOrigin: getAppOrigin(request),
    });
    if (done.paidTwice === 0) await markUnfulfilledPaymentResolved(sessionId, '[cec-pack/confirm]');
    return NextResponse.json({ ok: true, classes: done.total, paid_twice: done.paidTwice });
  } catch (error) {
    if (error instanceof Error && error.message === PAYMENT_REVERSED) {
      return NextResponse.json(PAYMENT_REVERSED_BODY, { status: 403 });
    }
    console.error('[cec-pack] confirm', error);
    void captureServerError(error, { route: '/api/lms/cec-pack/confirm' });
    return NextResponse.json({ detail: 'Could not add your classes just now' }, { status: 503 });
  }
}
