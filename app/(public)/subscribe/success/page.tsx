import Link from 'next/link';

import { PaymentCheckNotice } from '@/components/payment-confirmation/PaymentCheckNotice';
import { isTrialMembershipCheckout } from '@/lib/payment-confirmation';
import { checkCheckoutPayment } from '@/lib/payment-confirmation-check';
import {
  isIndividualMembershipCheckoutSession,
  syncIndividualMembershipFromCheckoutSession,
} from '@/lib/server/membership-checkout-sync';
import type Stripe from 'stripe';

import { SubscribeSuccessClient } from './SubscribeSuccessClient';

// Reads the query string and asks Stripe on every request.
export const dynamic = 'force-dynamic';

/** Set by app/api/lms/subscription/checkout/route.ts on the yearly membership checkout. */
const MEMBERSHIP_CHECKOUT_SOURCE = 'carsi-pro-annual';

/**
 * UNI-4231 (LB-D2): this page used to welcome anyone who opened the address. It now shows
 * the welcome only after Stripe confirms a paid subscription checkout; any other outcome
 * gets neutral wording and a way to get help.
 */
export default async function SubscribeSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  const payment = await checkCheckoutPayment(sessionId, {
    // A coaching or team subscription must not confirm yearly membership.
    belongsHere: (session) =>
      session.mode === 'subscription' && session.metadata?.source === MEMBERSHIP_CHECKOUT_SOURCE,
  });

  if (payment.state === 'confirmed' && sessionId && payment.session) {
    const session = payment.session as Stripe.Checkout.Session;
    if (isIndividualMembershipCheckoutSession(session)) {
      await syncIndividualMembershipFromCheckoutSession(session);
    }
    const trialStart = isTrialMembershipCheckout(session);
    return <SubscribeSuccessClient sessionId={sessionId} trialStart={trialStart} />;
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#050505] px-4 py-16 text-white">
      <div className="flex w-full max-w-lg flex-col items-center gap-8 text-center">
        <PaymentCheckNotice
          state={payment.state === 'confirmed' ? 'missing' : payment.state}
          headingClassName="font-mono text-3xl font-bold text-white"
          bodyClassName="mt-3 text-white/60"
          linkClassName="font-semibold text-[#00F5FF] underline underline-offset-2"
        />
        <Link
          href="/membership"
          className="w-full rounded-sm border border-white/[0.08] py-3 font-mono text-sm font-semibold text-white/80 transition-colors hover:border-white/20 hover:text-white"
        >
          Back to membership
        </Link>
      </div>
    </main>
  );
}
