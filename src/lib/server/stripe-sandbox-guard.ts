/**
 * Refuse scripts that mutate Stripe state unless the API key is clearly test mode.
 * Live keys must never be passed to disposable test-clock tooling.
 */

export function assertStripeTestSandbox(env: NodeJS.ProcessEnv = process.env): void {
  const key = env.STRIPE_SECRET_KEY?.trim() ?? '';
  if (!key) {
    throw new Error('STRIPE_SECRET_KEY is not set — use a Stripe test key (sk_test_…).');
  }
  if (!key.startsWith('sk_test_')) {
    throw new Error(
      'Refusing to run: STRIPE_SECRET_KEY must be a test key (sk_test_…). Do not use live keys for test clocks.'
    );
  }
}
