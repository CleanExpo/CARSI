/**
 * Manual Stripe Test Clock helper for yearly membership lapse/grace checks.
 * NOT run in CI. Refuses live API keys.
 *
 *   npm run membership:stripe-test-clock
 *   npm run membership:stripe-test-clock -- --advance-days 400
 */
import Stripe from 'stripe';

import { assertStripeTestSandbox } from '../src/lib/server/stripe-sandbox-guard';

function parseDays(argv: string[]): number {
  const i = argv.indexOf('--advance-days');
  if (i === -1) return 0;
  const raw = argv[i + 1];
  const n = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

async function main() {
  assertStripeTestSandbox();
  const advanceDays = parseDays(process.argv.slice(2));
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-02-25.clover',
  });

  const list = await stripe.prices.list({
    lookup_keys: ['carsi_pro_annual'],
    active: true,
    limit: 1,
  });
  const price = list.data[0] ?? null;
  if (!price) {
    throw new Error(
      'No yearly price with lookup_key carsi_pro_annual. Run npm run membership:stripe-ensure-price or see docs/runbooks/rana-stripe-connection.md Step A.'
    );
  }

  const clock = await stripe.testHelpers.testClocks.create({
    frozen_time: Math.floor(Date.now() / 1000),
    name: `carsi-membership-golden-${new Date().toISOString().slice(0, 10)}`,
  });

  const customer = await stripe.customers.create({
    email: `test-clock-${clock.id.slice(-8)}@carsi-golden.invalid`,
    test_clock: clock.id,
    metadata: { carsi_golden_path: 'test_clock' },
  });

  const subscription = await stripe.subscriptions.create({
    customer: customer.id,
    items: [{ price: price.id }],
    trial_period_days: 7,
    metadata: { plan: 'pro_annual', carsi_user_id: 'REPLACE_WITH_REAL_USER_ID_AFTER_CHECKOUT' },
  });

  console.log('\nCARSI membership Test Clock created (test mode only):\n');
  console.log(`  test_clock_id:     ${clock.id}`);
  console.log(`  customer_id:       ${customer.id}`);
  console.log(`  subscription_id:   ${subscription.id}`);
  console.log(`  status:            ${subscription.status}`);
  console.log(
    '\nWire webhooks to your app, then attach carsi_user_id in metadata before relying on enrolment.'
  );
  console.log(
    'Advance time in Dashboard (Billing → Test clocks) or re-run with --advance-days N.\n'
  );

  if (advanceDays > 0) {
    const target = clock.frozen_time + advanceDays * 86_400;
    const advanced = await stripe.testHelpers.testClocks.advance(clock.id, {
      frozen_time: target,
    });
    console.log(`Advanced clock to unix ${advanced.frozen_time} (+${advanceDays} days).`);
    const sub = await stripe.subscriptions.retrieve(subscription.id);
    console.log(`Subscription status now: ${sub.status}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
