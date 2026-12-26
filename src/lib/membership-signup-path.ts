/**
 * Logged-out "Start membership" flow. A buyer with no session used to be sent to `/login`,
 * a dead end for anyone without an account. They now go to `/register` with `next` pointing
 * back at the membership enrol path; the register form sees that target and starts the membership checkout
 * as the newly created user, so the Stripe session (and the entitlement it grants) carries
 * that user's id. Signing in instead keeps the same `next`, returning the buyer to the membership flow.
 */

import { YEARLY_MEMBERSHIP_ENROL_HREF, YEARLY_MEMBERSHIP_HREF } from '@/lib/membership-marketing';

/** Full membership marketing landing (plan, library, checkout block). */
export const MEMBERSHIP_PATH = YEARLY_MEMBERSHIP_HREF;

/** Canonical Stripe checkout entry (campaign links). */
export const MEMBERSHIP_ENROL_PATH = YEARLY_MEMBERSHIP_ENROL_HREF;

const MEMBERSHIP_RESUME_PATHS = new Set([
  MEMBERSHIP_PATH,
  MEMBERSHIP_ENROL_PATH,
  '/subscribe',
]);

/** Where a logged-out visitor goes when they click Start yearly membership. */
export function membershipSignupPath(): string {
  return `/register?next=${encodeURIComponent(MEMBERSHIP_ENROL_PATH)}`;
}

/** Sign-in link for the register page, preserving a safe same-origin `next`. */
export function loginPathWithNext(next: string | null | undefined): string {
  const safe = safeNextPath(next);
  return safe ? `/login?next=${encodeURIComponent(safe)}` : '/login';
}

/** Sign-up link for the login page, preserving a safe same-origin `next`. */
export function registerPathWithNext(next: string | null | undefined): string {
  const safe = safeNextPath(next);
  return safe ? `/register?next=${encodeURIComponent(safe)}` : '/register';
}

/** A same-origin path, or null. Rejects absolute and protocol-relative URLs. */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) {
    return null;
  }
  return next;
}

/** True when a post-registration `next` asks to resume the membership checkout. */
export function isMembershipCheckoutResume(next: string | null | undefined): boolean {
  const safe = safeNextPath(next);
  if (!safe) return false;
  const path = safe.split(/[?#]/, 1)[0];
  return MEMBERSHIP_RESUME_PATHS.has(path);
}

/** Land the buyer on the page they started from after a failed auto-checkout. */
export function membershipResumeLandingPath(next: string | null | undefined): string {
  const safe = safeNextPath(next);
  if (!safe) return MEMBERSHIP_ENROL_PATH;
  const path = safe.split(/[?#]/, 1)[0];
  return MEMBERSHIP_RESUME_PATHS.has(path) ? path : MEMBERSHIP_ENROL_PATH;
}
