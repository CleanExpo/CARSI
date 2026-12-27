'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { apiClient, ApiClientError } from '@/lib/api/client';
import { PAYMENT_SUPPORT_EMAIL } from '@/lib/payment-confirmation';

type State = 'adding' | 'ready' | 'sign_in' | 'other_account' | 'reversed' | 'delayed';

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
  const [paidTwice, setPaidTwice] = useState(0);

  useEffect(() => {
    let live = true;
    apiClient
      .post<{ paid_twice?: number }>('/api/lms/cec-pack/confirm', { session_id: sessionId })
      .then((done) => {
        if (!live) return;
        setPaidTwice(done.paid_twice ?? 0);
        setState('ready');
      })
      .catch((error: unknown) => {
        if (!live) return;
        const status = error instanceof ApiClientError ? error.status : 0;
        // 404: signed in, but to an account that did not make this payment.
        if (status === 401) setState('sign_in');
        else if (status === 403) setState('reversed');
        else setState(status === 404 ? 'other_account' : 'delayed');
      });
    return () => {
      live = false;
    };
  }, [sessionId, attempt]);

  const link =
    'inline-flex min-h-12 items-center justify-center rounded-full bg-[#146fc2] px-8 text-base font-semibold text-white hover:bg-[#0f5fa8]';

  const supportLink = (
    <a className="font-semibold text-[#146fc2] underline" href={`mailto:${PAYMENT_SUPPORT_EMAIL}`}>
      {PAYMENT_SUPPORT_EMAIL}
    </a>
  );

  return (
    <div aria-live="polite">
      {state === 'adding' ? (
        <p className="text-lg text-slate-600">Adding your 14 classes…</p>
      ) : null}
      {state === 'ready' ? (
        <>
          <p className="text-lg text-slate-600">
            All 14 classes are in My Learning.
            {paidTwice === 0 ? ' Your tax invoice is on its way by email.' : null}
          </p>
          {paidTwice > 0 ? (
            <p className="mt-4 text-lg text-slate-600">
              You already had {paidTwice} of them, so you have paid for{' '}
              {paidTwice === 1 ? 'it' : 'those'} twice. We have flagged this payment. Please email{' '}
              {supportLink} so we can sort it out.
            </p>
          ) : null}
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
      {state === 'other_account' ? (
        <p className="text-lg text-slate-600">
          We could not match this payment to the account you are signed in to. Sign out, sign in
          with the account you paid with, then open this page again. Please do not pay again. If
          that does not work, email {supportLink}.
        </p>
      ) : null}
      {state === 'reversed' ? (
        <p className="text-lg text-slate-600">
          This payment was refunded or reversed, so the classes are not in your account. If that is
          not right, email {supportLink}.
        </p>
      ) : null}
      {state === 'delayed' ? (
        <>
          <p className="text-lg text-slate-600">
            Your payment went through, but adding the classes is taking longer than usual. Please do
            not pay again. If they are not in My Learning in 10 minutes, email {supportLink}.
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
