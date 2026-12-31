'use client';

import { Loader2 } from 'lucide-react';
import { useState } from 'react';

import { coachingPrimaryBtn } from '@/components/coaching-portal/coaching-ui';

/** Opens the member's own Stripe billing page: card, invoices, cancel. */
export function CoachingBillingButton({
  label = 'Open Stripe billing portal',
  className = '',
}: {
  label?: string;
  className?: string;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/coaching/portal/billing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; detail?: string };
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setError(data.detail ?? 'Could not open billing.');
    } catch {
      setError('Could not open billing.');
    }
    setLoading(false);
  }

  return (
    <div className={className}>
      <button
        type="button"
        className={coachingPrimaryBtn}
        disabled={loading}
        onClick={() => void open()}
      >
        {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}
        {label}
      </button>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}
    </div>
  );
}
