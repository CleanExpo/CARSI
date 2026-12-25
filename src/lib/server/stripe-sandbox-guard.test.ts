import { describe, expect, it } from 'vitest';

import { assertStripeTestSandbox } from './stripe-sandbox-guard';

describe('assertStripeTestSandbox', () => {
  it('accepts sk_test keys', () => {
    expect(() =>
      assertStripeTestSandbox({ STRIPE_SECRET_KEY: 'sk_test_placeholder' })
    ).not.toThrow();
  });

  it('refuses missing keys', () => {
    expect(() => assertStripeTestSandbox({})).toThrow(/STRIPE_SECRET_KEY/);
  });

  it('refuses live keys', () => {
    expect(() => assertStripeTestSandbox({ STRIPE_SECRET_KEY: 'sk_live_secret' })).toThrow(
      /test key/
    );
  });
});
