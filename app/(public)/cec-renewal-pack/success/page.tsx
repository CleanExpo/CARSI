import type { Metadata } from 'next';

import { CecPackSuccessClient } from '@/components/cec-pack/CecPackSuccessClient';
import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { PaymentCheckNotice } from '@/components/payment-confirmation/PaymentCheckNotice';
import { CEC_PACK_SUCCESS_PATH, cecPackFromSession } from '@/lib/cec-pack/pack';
import { checkCheckoutPayment } from '@/lib/payment-confirmation-check';

// Asks Stripe on every request. Not behind the sales flag: a buyer must always see their result.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your CEC Renewal Pack',
  robots: { index: false, follow: false },
};

export default async function CecPackSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  const payment = await checkCheckoutPayment(sessionId, {
    belongsHere: (session) => cecPackFromSession(session.metadata) !== null,
  });
  return (
    <section className="bg-white py-20 md:py-28">
      <div className={`${PUBLIC_SHELL_INNER_CLASS} max-w-2xl`}>
        {payment.state === 'confirmed' && typeof sessionId === 'string' ? (
          <>
            <h1 className="mb-4 font-[family-name:var(--font-display)] text-[2.15rem] leading-[1.1] font-semibold tracking-[-0.02em] text-slate-950 md:text-[3rem]">
              Thank you. Your payment is confirmed.
            </h1>
            <CecPackSuccessClient
              sessionId={sessionId}
              returnTo={`${CEC_PACK_SUCCESS_PATH}?session_id=${encodeURIComponent(sessionId)}`}
            />
          </>
        ) : (
          <PaymentCheckNotice state={payment.state === 'confirmed' ? 'missing' : payment.state} />
        )}
      </div>
    </section>
  );
}
