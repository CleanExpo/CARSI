'use client';

import { useState, type ReactNode } from 'react';

import { apiClient, ApiClientError } from '@/lib/api/client';

export function MemberBillingPortalButton({
  returnPath = '/dashboard/membership',
  className,
  children,
}: {
  returnPath?: string;
  className?: string;
  children?: ReactNode;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openPortal() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.post<{ url?: string }>('/api/lms/subscription/portal', {
        return_url: `${window.location.origin}${returnPath}`,
      });
      if (data.url) {
        window.location.href = data.url;
        return;
      }
      setError('Billing portal is not available yet.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not open billing portal.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-stretch gap-1">
      <button type="button" onClick={openPortal} disabled={loading} className={className}>
        {loading ? 'Opening billing portal…' : (children ?? 'Manage billing & payment method')}
      </button>
      {error ? <span className="text-sm text-red-600">{error}</span> : null}
    </span>
  );
}
