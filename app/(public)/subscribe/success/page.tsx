import Link from 'next/link';

import { PaymentCheckNotice } from '@/components/payment-confirmation/PaymentCheckNotice';
import { checkCheckoutPayment } from '@/lib/payment-confirmation-check';

import { SubscribeSuccessClient } from './SubscribeSuccessClient';

// Reads the query string and asks Stripe on every request.
export const dynamic = 'force-dynamic';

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
    belongsHere: (session) => session.mode === 'subscription',
  });

  if (payment.state === 'confirmed' && sessionId) {
    return <SubscribeSuccessClient sessionId={sessionId} />;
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
          href="/subscribe"
          className="w-full rounded-sm border border-white/[0.08] py-3 font-mono text-sm font-semibold text-white/80 transition-colors hover:border-white/20 hover:text-white"
        >
          Back to membership
        </Link>
      </div>
    </main>
  );
}
