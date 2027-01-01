import Link from 'next/link';

import { coachingPortalPath } from '@/lib/coaching-portal/coaching-portal-paths';

/** Shown while the latest payment is not settled. `showLink` is for pages other than Billing. */
export function CoachingPaymentDueNotice({ showLink = false }: { showLink?: boolean }) {
  return (
    <div
      role="status"
      data-testid="coaching-payment-due"
      className="mb-6 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100"
    >
      Your latest coaching payment has not gone through. Update your card to keep your workspace and
      sessions going.
      {showLink ? (
        <>
          {' '}
          <Link
            href={coachingPortalPath('/billing')}
            className="font-semibold text-white underline underline-offset-2"
          >
            Open billing
          </Link>
        </>
      ) : null}
    </div>
  );
}
