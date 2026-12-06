import { carsiCoachingAddOnContactEmail } from '@/lib/marketing/carsi-coaching-program';

export type CoachingBookingMode = 'external' | 'support_email';

export type CoachingBookingDestination = {
  /** Resolved href for the member CTA (HTTPS booking page or mailto support). */
  href: string;
  mode: CoachingBookingMode;
  ctaLabel: string;
  /** Shown under the CTA so members know what will happen when they click. */
  helperText: string;
  /** True when CARSI_COACHING_BOOKING_URL was set and passed validation. */
  externalConfigured: boolean;
};

const BOOKING_MAIL_SUBJECT = 'Book my Business Coaching session';

function supportMailto(): string {
  return `mailto:${carsiCoachingAddOnContactEmail}?subject=${encodeURIComponent(BOOKING_MAIL_SUBJECT)}`;
}

function isAllowedExternalBookingUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol === 'https:' || u.protocol === 'http:') return Boolean(u.hostname.trim());
    if (u.protocol === 'mailto:') return Boolean(u.pathname || u.href.startsWith('mailto:'));
    return false;
  } catch {
    return false;
  }
}

/**
 * Resolve the coaching session booking CTA from server env.
 * Never returns an empty href — missing or invalid CARSI_COACHING_BOOKING_URL falls back to support mailto.
 */
export function resolveCoachingBookingDestination(
  env: NodeJS.ProcessEnv = process.env
): CoachingBookingDestination {
  const configured = env.CARSI_COACHING_BOOKING_URL?.trim() ?? '';

  if (configured && isAllowedExternalBookingUrl(configured)) {
    const u = new URL(configured);
    const isMailto = u.protocol === 'mailto:';
    return {
      href: configured,
      mode: isMailto ? 'support_email' : 'external',
      ctaLabel: isMailto ? 'Email CARSI to book' : 'Book your session',
      helperText: isMailto
        ? 'Opens your email app with a pre-filled message to our team — we will reply with available times.'
        : 'Opens our scheduling page in a new tab. Finish profile and assessment first. After you book, the session shows on Sessions when it is on your calendar.',
      externalConfigured: !isMailto,
    };
  }

  return {
    href: supportMailto(),
    mode: 'support_email',
    ctaLabel: 'Email CARSI to book',
    helperText:
      'Online scheduling is not configured yet. Email our team and we will arrange your consultation.',
    externalConfigured: false,
  };
}
