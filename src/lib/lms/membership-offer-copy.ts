/**
 * Shared yearly membership commercial copy (UNI-4148). Prices and trial length come from
 * `membership-prices.ts` only — do not hardcode dollar amounts in UI.
 */

import {
  INDIVIDUAL_MEMBERSHIP,
  INDIVIDUAL_MEMBERSHIP_TRIAL_DAYS,
  formatMembershipAud,
} from './membership-prices';

export { INDIVIDUAL_MEMBERSHIP_TRIAL_DAYS };

export function membershipPrimaryCtaLabel(reason: 'lapsed' | string | null): string {
  if (reason === 'lapsed') return 'Renew yearly membership';
  return 'Start yearly membership';
}

export type MembershipCommercialLine = { id: string; text: string };

/** Factual billing lines shown near the membership CTA (not legal guarantees). */
export function membershipCommercialLines(): MembershipCommercialLine[] {
  const price = formatMembershipAud(INDIVIDUAL_MEMBERSHIP);
  const trial = INDIVIDUAL_MEMBERSHIP_TRIAL_DAYS;
  return [
    {
      id: 'trial-price',
      text: `${trial}-day free trial, then ${price} per year (GST inclusive).`,
    },
    {
      id: 'first-charge',
      text: 'Your first charge date is shown in Stripe Checkout before you confirm.',
    },
    {
      id: 'renewal',
      text: 'Membership renews yearly until you cancel.',
    },
    {
      id: 'cancel',
      text: 'To cancel or update payment: open Yearly membership and choose Manage billing & payment method (Stripe Customer Portal). See Terms of Service for subscriptions.',
    },
  ];
}

export const MEMBERSHIP_INCLUDES_SHORT = [
  'All published CARSI courses for one learner for 12 months.',
  'Enrol in each course at no extra charge when you are an active member.',
  'PDF certificates when you complete a course.',
] as const;
