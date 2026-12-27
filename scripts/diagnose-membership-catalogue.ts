/**
 * Diagnose why a learner still sees catalogue prices instead of "Included in your membership".
 *
 *   npx tsx scripts/diagnose-membership-catalogue.ts --email you@example.com
 *   npx tsx scripts/diagnose-membership-catalogue.ts --user-id <uuid>
 *
 * Local dev fix when Stripe webhook did not run (row stuck on checkout_pending but Stripe sub exists):
 *
 *   npx tsx scripts/diagnose-membership-catalogue.ts --email you@example.com --activate-local
 *   npx tsx scripts/diagnose-membership-catalogue.ts --email you@example.com --grant-dev
 *
 * `--activate-local` — checkout_pending → trialing when stripe_subscription_id is already set (webhook lag).
 * `--grant-dev`      — local/staging only: mark yearly membership trialing without Stripe (abandoned checkout_pending).
 */
import 'dotenv/config';

import {
  CHECKOUT_RESERVATION_STATUS,
  decideMembershipEntitlement,
  getEntitlements,
} from '../src/lib/server/entitlements';
import { subscriptionsEnabled } from '../src/lib/server/subscriptions-flag';

function usage(): never {
  console.error(`
Usage:
  npx tsx scripts/diagnose-membership-catalogue.ts --email <learner@email>
  npx tsx scripts/diagnose-membership-catalogue.ts --user-id <uuid>
  ... --activate-local   (dev: pending → trialing when stripe_subscription_id exists)
  ... --grant-dev        (dev: grant trialing membership without Stripe — e.g. stuck checkout_pending)

Requires DATABASE_URL in .env
`);
  process.exit(1);
}

function arg(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  if (i === -1) return undefined;
  return process.argv[i + 1];
}

const email = arg('--email');
const userIdArg = arg('--user-id');
const activateLocal = process.argv.includes('--activate-local');
const grantDev = process.argv.includes('--grant-dev');

if (!email && !userIdArg) usage();

function refuseProduction(flag: string): void {
  if (process.env.NODE_ENV === 'production') {
    console.error(`\nRefusing ${flag} when NODE_ENV=production.`);
    process.exit(1);
  }
}

async function main() {
  if (!process.env.DATABASE_URL?.trim()) {
    console.error('DATABASE_URL is not set.');
    process.exit(1);
  }

  const { prisma } = await import('../src/lib/prisma');

  const user = userIdArg
    ? await prisma.lmsUser.findUnique({
        where: { id: userIdArg },
        select: { id: true, email: true, fullName: true },
      })
    : await prisma.lmsUser.findFirst({
        where: { email: { equals: email!, mode: 'insensitive' } },
        select: { id: true, email: true, fullName: true },
      });

  if (!user) {
    console.error('No lms_users row for that email/user-id.');
    process.exit(1);
  }

  console.log('--- Learner ---');
  console.log(`  id:    ${user.id}`);
  console.log(`  email: ${user.email}`);
  console.log(`  name:  ${user.fullName ?? '(none)'}`);

  console.log('\n--- Feature flags ---');
  console.log(`  SUBSCRIPTIONS_ENABLED: ${subscriptionsEnabled() ? 'true' : 'false'}`);

  let sub = await prisma.lmsSubscription.findUnique({
    where: { userId: user.id },
  });

  console.log('\n--- lms_subscriptions ---');
  if (!sub) {
    console.log('  (no row — learner has never started membership checkout, or row was deleted)');
  } else {
    console.log(`  status:                 ${sub.status}`);
    console.log(`  plan:                   ${sub.plan}`);
    console.log(`  stripe_subscription_id: ${sub.stripeSubscriptionId ?? '(null)'}`);
    console.log(`  stripe_customer_id:     ${sub.stripeCustomerId ?? '(null)'}`);
    console.log(`  current_period_end:     ${sub.currentPeriodEnd?.toISOString() ?? '(null)'}`);
    console.log(`  cancel_at_period_end:   ${sub.cancelAtPeriodEnd}`);
    console.log(`  updated_at:             ${sub.updatedAt.toISOString()}`);
  }

  if (grantDev) {
    refuseProduction('--grant-dev');
    const periodEnd = new Date();
    periodEnd.setUTCFullYear(periodEnd.getUTCFullYear() + 1);
    const devSubId = `dev_sub_${user.id.replace(/-/g, '').slice(0, 24)}`;
    const devCusId = `dev_cus_${user.id.replace(/-/g, '').slice(0, 24)}`;
    sub = await prisma.lmsSubscription.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        status: 'trialing',
        plan: 'pro_annual',
        stripeSubscriptionId: devSubId,
        stripeCustomerId: devCusId,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
      },
      update: {
        status: 'trialing',
        plan: 'pro_annual',
        stripeSubscriptionId: sub?.stripeSubscriptionId?.trim()
          ? sub.stripeSubscriptionId
          : devSubId,
        stripeCustomerId: sub?.stripeCustomerId?.trim() ? sub.stripeCustomerId : devCusId,
        currentPeriodEnd: periodEnd,
        cancelAtPeriodEnd: false,
      },
    });
    console.log('\n✓ Granted local dev yearly membership (trialing, no Stripe charge).');
    console.log('  Re-run without --grant-dev to verify entitlements.');
  } else if (activateLocal) {
    refuseProduction('--activate-local');
    if (!sub) {
      console.error('\nNo subscription row to activate.');
      process.exit(1);
    }
    if (sub.status !== CHECKOUT_RESERVATION_STATUS) {
      console.log(
        `\n--activate-local skipped: status is already "${sub.status}" (not checkout_pending).`
      );
    } else if (!sub.stripeSubscriptionId?.trim()) {
      console.error('\n--activate-local skipped: checkout_pending but no stripe_subscription_id.');
      console.error(
        '  You opened checkout but did not pay (or webhook never ran). For local testing use:'
      );
      console.error(`  npm run membership:diagnose -- --email ${user.email} --grant-dev`);
      process.exit(1);
    } else {
      sub = await prisma.lmsSubscription.update({
        where: { userId: user.id },
        data: { status: 'trialing' },
      });
      console.log('\n✓ Updated status checkout_pending → trialing (local dev only).');
    }
  }

  const ent = await getEntitlements(user.id);
  const decision = decideMembershipEntitlement(
    sub ? { status: sub.status, currentPeriodEnd: sub.currentPeriodEnd } : null
  );

  console.log('\n--- Entitlement (what the catalogue uses) ---');
  console.log(`  hasActiveMembership: ${ent.hasActiveMembership}`);
  console.log(`  reason:            ${ent.reason}`);
  console.log(`  entitledCourseIds:   ${ent.entitledCourseIds ?? 'null'}`);

  console.log('\n--- Catalogue UI expectation ---');
  if (ent.hasActiveMembership) {
    console.log('  ✓ Paid courses should show "Included in your membership" and membership enrol.');
  } else {
    console.log('  ✗ Learner is NOT entitled — list prices and Stripe checkout are expected.');
    if (sub?.status === CHECKOUT_RESERVATION_STATUS) {
      console.log('\n  Likely cause: row stuck on checkout_pending (webhook never applied).');
      console.log('  Fix (local):   npm run membership:diagnose -- --email ... --grant-dev');
      console.log(
        '  Or pay + webhook: stripe listen --forward-to localhost:3000/api/webhooks/stripe'
      );
      console.log(
        '  Fix (proper):  stripe listen --forward-to localhost:3000/api/webhooks/stripe  then replay event, or use Stripe Dashboard → subscription → verify status.'
      );
    } else if (!sub) {
      console.log(
        '\n  No membership row. Complete yearly checkout or grant via admin yearly membership tool.'
      );
    } else if (decision.reason === 'lapsed') {
      console.log('\n  Membership lapsed/canceled. Renew from /membership or billing portal.');
    }
  }

  const paidSample = await prisma.lmsCourse.findFirst({
    where: {
      status: 'published',
      isFree: false,
      priceAud: { gt: 0 },
    },
    select: { slug: true, priceAud: true, title: true },
  });
  if (paidSample) {
    console.log('\n--- Sample paid course ---');
    console.log(
      `  ${paidSample.slug} ($${paidSample.priceAud}) — ${paidSample.title.slice(0, 60)}`
    );
  }

  console.log('');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
