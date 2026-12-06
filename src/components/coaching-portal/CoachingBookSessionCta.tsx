'use client';

import type { CoachingBookingDestination } from '@/lib/coaching-portal/coaching-booking-destination';

import { coachingMuted, coachingPrimaryBtn } from '@/components/coaching-portal/coaching-ui';

type Props = {
  booking: CoachingBookingDestination;
  className?: string;
  testId?: string;
};

/**
 * Member booking CTA — external scheduler or support email, never a dead button.
 */
export function CoachingBookSessionCta({ booking, className = '', testId = 'coaching-book-session-cta' }: Props) {
  const isExternal = booking.mode === 'external';

  return (
    <div className={className} data-testid={testId}>
      <a
        href={booking.href}
        className={`inline-flex ${coachingPrimaryBtn}`}
        {...(isExternal
          ? { target: '_blank', rel: 'noopener noreferrer' }
          : {})}
      >
        {booking.ctaLabel}
      </a>
      <p className={`mt-3 max-w-xl text-sm ${coachingMuted}`}>{booking.helperText}</p>
    </div>
  );
}