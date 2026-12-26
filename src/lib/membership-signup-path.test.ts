import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  isMembershipCheckoutResume,
  loginPathWithNext,
  membershipResumeLandingPath,
  membershipSignupPath,
  registerPathWithNext,
  safeNextPath,
} from './membership-signup-path';

describe('membership signup path', () => {
  it('sends a logged-out buyer to register, returning to /membership/enrol', () => {
    expect(membershipSignupPath()).toBe('/register?next=%2Fmembership%2Fenrol');
  });

  it('resumes checkout for /membership, /subscribe, and /membership/enrol', () => {
    expect(isMembershipCheckoutResume('/membership')).toBe(true);
    expect(isMembershipCheckoutResume('/subscribe')).toBe(true);
    expect(isMembershipCheckoutResume('/membership/enrol')).toBe(true);
    expect(isMembershipCheckoutResume('/subscribe?checkout=cancelled')).toBe(true);
    expect(isMembershipCheckoutResume('/subscribe#faq')).toBe(true);
    expect(isMembershipCheckoutResume('/subscriber')).toBe(false);
    expect(isMembershipCheckoutResume('/dashboard')).toBe(false);
    expect(isMembershipCheckoutResume('/courses/water-damage-essentials')).toBe(false);
    expect(isMembershipCheckoutResume(null)).toBe(false);
  });

  it('never treats an off-site target as safe', () => {
    for (const bad of [
      '//evil.example/subscribe',
      '/\\evil.example',
      'https://evil.example/subscribe',
    ]) {
      expect(safeNextPath(bad)).toBeNull();
      expect(isMembershipCheckoutResume(bad)).toBe(false);
      expect(loginPathWithNext(bad)).toBe('/login');
      expect(registerPathWithNext(bad)).toBe('/register');
    }
  });

  it('keeps next on the sign-up link so a new coaching buyer returns to checkout', () => {
    expect(registerPathWithNext('/ccw-training')).toBe('/register?next=%2Fccw-training');
    expect(registerPathWithNext(null)).toBe('/register');
  });

  it('lands failed auto-checkout on the same membership surface', () => {
    expect(membershipResumeLandingPath('/membership/enrol')).toBe('/membership/enrol');
    expect(membershipResumeLandingPath('/subscribe')).toBe('/subscribe');
    expect(membershipResumeLandingPath('/dashboard')).toBe('/membership/enrol');
  });

  it('keeps next on the sign-in link so an existing customer returns to /subscribe', () => {
    expect(loginPathWithNext('/subscribe')).toBe('/login?next=%2Fsubscribe');
    expect(loginPathWithNext(undefined)).toBe('/login');
  });

  it('the membership CTA no longer routes a 401 to /login', () => {
    const cta = readFileSync(
      join(process.cwd(), 'src/components/membership/SubscribeCta.tsx'),
      'utf8'
    );
    expect(cta).toContain('membershipSignupPath()');
    expect(cta).not.toMatch(/\/login\?next=/);
  });
});
