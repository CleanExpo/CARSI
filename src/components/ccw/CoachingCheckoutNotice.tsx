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
      className="w-full max-w-md rounded-xl border border-[#2490ed]/25 bg-[#eef5fb] px-4 py-3 text-sm text-slate-700"
    >
      {message}
    </p>
  );
}
