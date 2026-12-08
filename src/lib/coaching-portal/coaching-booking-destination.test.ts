import { describe, expect, it } from 'vitest';

import { resolveCoachingBookingDestination } from '@/lib/coaching-portal/coaching-booking-destination';

describe('resolveCoachingBookingDestination', () => {
  it('uses HTTPS booking URL when configured', () => {
    const d = resolveCoachingBookingDestination({
      CARSI_COACHING_BOOKING_URL: 'https://calendly.com/carsi/first-session',
    });
    expect(d.mode).toBe('external');
    expect(d.externalConfigured).toBe(true);
    expect(d.href).toBe('https://calendly.com/carsi/first-session');
    expect(d.ctaLabel).toBe('Book your session');
  });

  it('falls back to support mailto when env is unset', () => {
    const d = resolveCoachingBookingDestination({});
    expect(d.mode).toBe('support_email');
    expect(d.externalConfigured).toBe(false);
    expect(d.href.startsWith('mailto:')).toBe(true);
    expect(d.href).toContain('Book');
  });

  it('falls back when URL is invalid', () => {
    const d = resolveCoachingBookingDestination({
      CARSI_COACHING_BOOKING_URL: 'not-a-valid-url',
    });
    expect(d.mode).toBe('support_email');
    expect(d.externalConfigured).toBe(false);
  });

  it('rejects javascript: pseudo URLs', () => {
    const d = resolveCoachingBookingDestination({
      CARSI_COACHING_BOOKING_URL: 'javascript:alert(1)',
    });
    expect(d.mode).toBe('support_email');
    expect(d.externalConfigured).toBe(false);
  });

  it('accepts mailto in env as support flow', () => {
    const d = resolveCoachingBookingDestination({
      CARSI_COACHING_BOOKING_URL: 'mailto:custom@example.com?subject=Book',
    });
    expect(d.mode).toBe('support_email');
    expect(d.href).toContain('mailto:custom@example.com');
  });
});