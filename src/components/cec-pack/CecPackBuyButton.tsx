'use client';

import { useState } from 'react';

import { analyticsConsentCheckoutField } from '@/lib/analytics/consent-client';
import { apiClient, ApiClientError } from '@/lib/api/client';
import { CEC_PACK_PATH } from '@/lib/cec-pack/pack';

export function CecPackBuyButton({ label, className }: { label: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; held: string[] } | null>(null);

  async function buy() {
    setBusy(true);
    setProblem(null);
    try {
      const data = await apiClient.post<{ checkout_url: string }>('/api/lms/cec-pack/checkout', {
        ...analyticsConsentCheckoutField(),
      });
      // Stay busy: the browser is leaving for the payment page.
      window.location.href = data.checkout_url;
      return;
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(CEC_PACK_PATH)}`;
        return;
      }
      const held =
        error instanceof ApiClientError && Array.isArray(error.payload?.held)
          ? error.payload.held.filter((t): t is string => typeof t === 'string')
          : [];
      setProblem({
        text:
          error instanceof ApiClientError && error.message
            ? error.message
            : 'Could not start checkout. You have not been charged. Please try again.',
        held,
      });
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={buy}
        disabled={busy}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#146fc2] px-8 text-base font-semibold text-white hover:bg-[#0f5fa8] focus-visible:ring-2 focus-visible:ring-[#2490ed]/45 focus-visible:ring-offset-2 focus-visible:outline-none disabled:opacity-70 sm:w-auto"
      >
        {busy ? 'Opening secure checkout…' : label}
      </button>
      <div role="alert" aria-live="assertive">
        {problem ? (
          <div className="mt-4 max-w-md rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-slate-800">
            <p>{problem.text}</p>
            {problem.held.length > 0 ? (
              <ul className="mt-2 list-disc pl-5">
                {problem.held.map((title) => (
                  <li key={title}>{title}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
