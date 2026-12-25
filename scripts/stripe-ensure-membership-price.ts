/**
 * Ensure the individual yearly membership Price exists in Stripe Test mode.
 *
 * Same operator contract as course checkout: one recurring yearly AUD price on the
 * CARSI Pro product, tagged with lookup key `carsi_pro_annual`. No Price id belongs in .env.
 *
 *   npm run membership:stripe-ensure-price
 */
import Stripe from 'stripe';

import { INDIVIDUAL_MEMBERSHIP } from '../src/lib/lms/membership-prices';
import { stripePriceMatches } from '../src/lib/server/membership-price-check';
import { assertStripeTestSandbox } from '../src/lib/server/stripe-sandbox-guard';
import { PRO_ANNUAL_LOOKUP_KEY } from '../src/lib/server/subscription-price';

async function main() {
  assertStripeTestSandbox();
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2026-02-25.clover',
  });

  const existing = await stripe.prices.list({
    lookup_keys: [PRO_ANNUAL_LOOKUP_KEY],
    active: true,
    limit: 1,
  });
  const match = existing.data[0];
  if (match && stripePriceMatches(match, INDIVIDUAL_MEMBERSHIP)) {
    console.log(
      `OK — yearly membership Price already exists (lookup_key ${PRO_ANNUAL_LOOKUP_KEY}).`
    );
    return;
  }

  if (match) {
    console.warn(
      `Found a Price with lookup_key ${PRO_ANNUAL_LOOKUP_KEY} but amount/interval do not match A$795/year. ` +
        'Archive it in the Dashboard and re-run this script.'
    );
    process.exit(1);
  }

  const product =
    (
      await stripe.products.search({
        query: "active:'true' AND name:'CARSI Pro Annual Membership'",
        limit: 1,
      })
    ).data[0] ??
    (await stripe.products.create({
      name: 'CARSI Pro Annual Membership',
      description:
        '100% access to all published CARSI courses for one learner for 12 months. GST inclusive.',
    }));

  const price = await stripe.prices.create({
    product: product.id,
    currency: INDIVIDUAL_MEMBERSHIP.currency,
    unit_amount: INDIVIDUAL_MEMBERSHIP.amountCents,
    lookup_key: PRO_ANNUAL_LOOKUP_KEY,
    tax_behavior: 'inclusive',
    recurring: { interval: INDIVIDUAL_MEMBERSHIP.interval },
  });

  console.log('\nCreated Stripe Test Price for yearly membership:');
  console.log(`  lookup_key: ${PRO_ANNUAL_LOOKUP_KEY}`);
  console.log(`  amount:     A$${INDIVIDUAL_MEMBERSHIP.amountCents / 100}/year (GST inclusive)`);
  console.log(`  product:    ${product.name}`);
  console.log('\nRestart dev if it was running, then try Start yearly membership again.\n');
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
