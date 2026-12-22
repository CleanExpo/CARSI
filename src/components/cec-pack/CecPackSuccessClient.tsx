'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { apiClient, ApiClientError } from '@/lib/api/client';
import { PAYMENT_SUPPORT_EMAIL } from '@/lib/payment-confirmation';

type State = 'adding' | 'ready' | 'sign_in' | 'delayed';

/** Shown only after the server has confirmed the payment with Stripe. */
export function CecPackSuccessClient({
  sessionId,
  returnTo,
}: {
  sessionId: string;
  returnTo: string;
}) {
  const [state, setState] = useState<State>('adding');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    apiClient
      .post('/api/lms/cec-pack/confirm', { session_id: sessionId })
      .then(() => live && setState('ready'))
      .catch((error: unknown) => {
        if (live)
          setState(error instanceof ApiClientError && error.status === 401 ? 'sign_in' : 'delayed');
      });
    return () => {
      live = false;
    };
  }, [sessionId, attempt]);

  const link =
    'inline-flex min-h-12 items-center justify-center rounded-full bg-[#146fc2] px-8 text-base font-semibold text-white hover:bg-[#0f5fa8]';

  return (
    <div aria-live="polite">
      {state === 'adding' ? (
        <p className="text-lg text-slate-600">Adding your 14 classes…</p>
      ) : null}
      {state === 'ready' ? (
        <>
          <p className="text-lg text-slate-600">
            All 14 classes are in My Learning. Your tax invoice is on its way by email.
          </p>
          <Link href="/dashboard/student" className={`mt-8 ${link}`}>
            Open My Learning
          </Link>
        </>
      ) : null}
      {state === 'sign_in' ? (
        <>
          <p className="text-lg text-slate-600">
            Sign in to the account you paid with to open your classes.
          </p>
          <Link href={`/login?next=${encodeURIComponent(returnTo)}`} className={`mt-8 ${link}`}>
            Sign in
          </Link>
        </>
      ) : null}
      {state === 'delayed' ? (
        <>
          <p className="text-lg text-slate-600">
            Your payment went through, but adding the classes is taking longer than usual. Please do
            not pay again. If they are not in My Learning in 10 minutes, email{' '}
            <a
              className="font-semibold text-[#146fc2] underline"
              href={`mailto:${PAYMENT_SUPPORT_EMAIL}`}
            >
              {PAYMENT_SUPPORT_EMAIL}
            </a>
            .
          </p>
          <button
            type="button"
            onClick={() => {
              setState('adding');
              setAttempt((n) => n + 1);
            }}
            className={`mt-8 ${link}`}
          >
            Try again
          </button>
        </>
      ) : null}
    </div>
  );
}
