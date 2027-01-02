'use client';

import { useSearchParams } from 'next/navigation';

const COPY: Record<string, string> = {
  cancelled:
    'Checkout was cancelled and you have not been charged. You can start again whenever you are ready.',
  resume: 'You are signed in. Choose Start coaching to continue to secure checkout.',
};

/** Says where the buyer is up to when they come back from Stripe or from creating an account. */
export function CoachingCheckoutNotice() {
  const message = COPY[useSearchParams()?.get('checkout') ?? ''];
  if (!message) return null;
  return (
    <p
      role="status"
      className="w-full max-w-md rounded-2xl bg-[#e6f0fb] px-5 py-4 text-[15px] text-slate-900"
    >
      {message}
    </p>
  );
}
