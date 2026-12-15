/**
 * Additive Stripe webhook handlers for the individual annual membership
 * (WS1-E1, GP-441). These are called from the EXISTING signature-verified,
 * idempotency-claimed webhook route — they do not fork it. Each handler is
 * idempotent (upsert keyed on the unique subscription id), so Stripe's
 * at-least-once delivery and the route's replay protection together guarantee a
 * single grant per subscription state.
 *
 * Handled events:
 *  - customer.subscription.created | updated → upsert the membership snapshot
 *  - customer.subscription.deleted           → mark the membership canceled
 *  - invoice.paid                            → refresh the membership from the
 *                                              linked subscription (renewal)
 *  - invoice.payment_failed                  → refresh (Stripe has already moved
 *                                              the subscription to past_due)
 *  - invoice.upcoming                        → pre-renewal reminder email for the
 *                                              yearly membership and Teams plans
 *                                              (see renewal-reminder.ts)
 */

import type Stripe from 'stripe';

import { parseAttributionJourneyId } from '@/lib/analytics/event-attribution';
import { getStripeClient } from '@/lib/api/stripe';
import {
  recordAttributedStage,
  tryRecordAttributedStage,
} from '@/lib/server/event-attribution';
import {
  readCancelAtPeriodEnd,
  readCurrentPeriodEnd,
  readCustomerId,
  readInvoiceSubscriptionId,
} from '@/lib/server/stripe-subscription-map';
import { CARSI_COACHING_MONTHLY_CHECKOUT_SOURCE } from '@/lib/server/carsi-coaching-monthly-checkout';
import {
  resolveUserIdForCoachingSubscription,
  upsertCoachingMonthlySubscription,
  upsertTerminalCoachingSubscriptionStatus,
} from '@/lib/server/carsi-coaching-subscription-store';
import {
  resolveUserIdForStripeSubscription,
  upsertSubscription,
  upsertTerminalSubscriptionStatus,
} from '@/lib/server/subscription-store';
import {
  readSubscriptionSeatQuantity,
  resolveTeamIdForStripeSubscription,
  upsertTeamSubscription,
  upsertTerminalTeamSubscriptionStatus,
} from '@/lib/server/team-subscription-store';
import {
  resolveTeamIdForOrgSubscription,
  updateOrgSubscriptionFromStripe,
} from '@/lib/server/org-subscription-store';
import {
  recordUnfulfilledPayment,
  resolveUnfulfilledPayment,
  type UnfulfilledPaymentReason,
} from '@/lib/server/payment-integrity-ledger';
import { isNeverPaidSubscription } from '@/lib/server/subscription-access-guard';
import { sendUpcomingRenewalReminder } from '@/lib/server/renewal-reminder';
import { trackSubscriptionLifecycleEvent } from '@/lib/server/subscription-analytics';
import { runWithSubscriptionInvoiceView } from '@/lib/server/subscription-invoice-view';

/** Stripe subscription lifecycle + invoice events this module owns. */
export const SUBSCRIPTION_EVENT_TYPES = new Set<string>([
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.upcoming',
]);

export function isSubscriptionEvent(type: string): boolean {
  return SUBSCRIPTION_EVENT_TYPES.has(type);
}

/**
 * Which product a Stripe subscription belongs to, read from its metadata.
 *  - individual `pro_annual`               → E1 `LmsSubscription`
 *  - Teams tiers (starter|growth|full_…)   → E2 `LmsTeamSubscription`
 *  - `org_monthly`                          → E3 `LmsOrgSubscription`
 *  - source `carsi-coaching-monthly`        → `CarsiCoachingMonthlySubscription`
 * Fails closed to `individual` only for the historical individual metadata; any
 * unknown plan is `unknown` and skipped (never mis-attached to a wrong table).
 */
export type SubscriptionKind = 'individual' | 'team' | 'org' | 'coaching' | 'unknown';

// 'business_owner' is the one Teams plan (GP-773, Phill 23/11/2026). The retired bundle ids stay
// routed to the team store so a stray event is never mis-attached elsewhere; they grant 0 seats.
const TEAM_PLANS = new Set(['business_owner', 'starter', 'growth', 'full_library', 'teams']);

function planFromSubscription(subscription: Stripe.Subscription): string {
  const plan = subscription.metadata?.plan;
  return typeof plan === 'string' && plan.trim() ? plan.trim().toLowerCase() : 'pro_annual';
}

async function trackStarted(subscription: Stripe.Subscription): Promise<void> {
  if (subscription.status !== 'active' && subscription.status !== 'trialing') return;
  await tryRecordAttributedStage(
    parseAttributionJourneyId(subscription.metadata?.attribution_journey_id),
    'subscription',
    { transactionId: subscription.id },
  );
  void trackSubscriptionLifecycleEvent({
    event: 'subscription_started',
    plan: planFromSubscription(subscription),
    subscriptionId: subscription.id,
    metadata: subscription.metadata,
  });
}

async function trackLapsed(subscription: Stripe.Subscription): Promise<void> {
  void trackSubscriptionLifecycleEvent({
    event: 'subscription_lapsed',
    plan: planFromSubscription(subscription),
    subscriptionId: subscription.id,
    metadata: subscription.metadata,
  });
}

export function subscriptionKindFromPlan(plan: string | null | undefined): SubscriptionKind {
  const p = (plan ?? '').trim().toLowerCase();
  if (p === 'pro_annual') return 'individual';
  if (p === 'org_monthly') return 'org';
  if (TEAM_PLANS.has(p) || p.startsWith('teams_')) return 'team';
  return 'unknown';
}

export function subscriptionKind(subscription: Stripe.Subscription): SubscriptionKind {
  const source =
    typeof subscription.metadata?.source === 'string'
      ? subscription.metadata.source.trim()
      : '';
  if (source === CARSI_COACHING_MONTHLY_CHECKOUT_SOURCE) {
    return 'coaching';
  }

  const plan =
    typeof subscription.metadata?.plan === 'string' ? subscription.metadata.plan : null;
  const kind = subscriptionKindFromPlan(plan);
  // Back-compat: an individual membership created before `plan` metadata was set
  // still carries `carsi_user_id` and no team/org id — treat as individual.
  if (kind === 'unknown' && typeof subscription.metadata?.carsi_user_id === 'string') {
    return 'individual';
  }
  return kind;
}

/** Best-effort email for a subscription's customer (to map to a CARSI user). */
async function emailForSubscriptionCustomer(
  subscription: Stripe.Subscription,
): Promise<string | null> {
  const customerId = readCustomerId(subscription);
  if (!customerId) return null;
  try {
    const customer = await getStripeClient().customers.retrieve(customerId);
    if (customer && !('deleted' in customer && customer.deleted)) {
      const email = (customer as Stripe.Customer).email;
      return email ? email.trim().toLowerCase() : null;
    }
  } catch (error) {
    console.error('[subscription-webhook] customer lookup failed:', error);
  }
  return null;
}

/** Unix-seconds Stripe `event.created` → Date, or null when absent/invalid. */
function eventCreatedToDate(event: Stripe.Event): Date | null {
  const secs = (event as unknown as { created?: unknown }).created;
  if (typeof secs !== 'number' || !Number.isFinite(secs)) return null;
  const d = new Date(secs * 1000);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Thrown so the route returns 5xx and Stripe redelivers once the owner row exists. */
export const SUBSCRIPTION_OWNER_PENDING = 'SUBSCRIPTION_OWNER_PENDING';

/**
 * GP-759: a live (active or trialing) CARSI subscription whose owner cannot be matched is
 * stored as an unfulfilled payment instead of being skipped silently. Team and org owners are
 * usually a race with the checkout success page writing the row, so that case throws and Stripe
 * retries; an individual or coaching subscriber who has no account is recorded and
 * acknowledged, because a retry cannot create the account. A lapsed snapshot grants nothing,
 * so it is left as before.
 */
async function holdUnownedEntitlingSubscription(
  subscription: Stripe.Subscription,
  reason: UnfulfilledPaymentReason,
  mode: 'retry' | 'acknowledge',
): Promise<void> {
  if (subscription.status !== 'active' && subscription.status !== 'trialing') return;
  // GP-641: a subscription whose latest payment was reversed, or which Stripe deleted, is owed
  // nothing: it is recorded closed and not retried while its owner is still unknown. The ledger
  // decides that on the same transaction as the record, with Stripe's latest invoice read first.
  const owed = await runWithSubscriptionInvoiceView(subscription.id, {}, (view) =>
    recordUnfulfilledPayment(subscription.id, reason, { subscription: view }),
  );
  if (owed && mode === 'retry') throw new Error(SUBSCRIPTION_OWNER_PENDING);
}

/**
 * Upsert the correct subscription record from a full subscription object,
 * dispatching by `source` for coaching, otherwise `plan` (individual / team / org).
 * `eventTimestamp` is the source event's `event.created`; it drives the
 * out-of-order guard in each store so a late (stale) snapshot cannot overwrite
 * newer state. Unknown/unresolvable → log-and-skip (never a wrong grant).
 */
async function applySubscriptionSnapshot(
  subscription: Stripe.Subscription,
  eventTimestamp: Date | null,
): Promise<void> {
  // GP-625: not a membership yet (or ever), so it writes no row and settles no payment record.
  if (isNeverPaidSubscription(subscription.status)) return;
  const kind = subscriptionKind(subscription);

  if (kind === 'team') {
    const teamId = await resolveTeamIdForStripeSubscription(subscription);
    if (!teamId) {
      console.warn('[subscription-webhook] team: could not resolve CARSI team; skipping', {
        subscriptionId: subscription.id,
      });
      await holdUnownedEntitlingSubscription(subscription, 'team_unresolved', 'retry');
      return;
    }
    const plan =
      typeof subscription.metadata?.plan === 'string'
        ? subscription.metadata.plan.trim().toLowerCase()
        : 'business_owner';
    await upsertTeamSubscription({
      teamId,
      stripeCustomerId: readCustomerId(subscription),
      stripeSubscriptionId: subscription.id,
      status: subscription.status,
      seatLimit: readSubscriptionSeatQuantity(subscription),
      currentPeriodEnd: readCurrentPeriodEnd(subscription),
      cancelAtPeriodEnd: readCancelAtPeriodEnd(subscription),
      plan,
      eventTimestamp,
    });
    await resolveUnfulfilledPayment(subscription.id);
    return;
  }

  if (kind === 'org') {
    const teamId = await resolveTeamIdForOrgSubscription(subscription);
    if (!teamId) {
      console.warn('[subscription-webhook] org: could not resolve CARSI org; skipping', {
        subscriptionId: subscription.id,
      });
      await holdUnownedEntitlingSubscription(subscription, 'team_unresolved', 'retry');
      return;
    }
    const applied = await updateOrgSubscriptionFromStripe({
      teamId,
      stripeCustomerId: readCustomerId(subscription),
      stripeSubscriptionId: subscription.id,
      status: subscription.status,
      currentPeriodEnd: readCurrentPeriodEnd(subscription),
      cancelAtPeriodEnd: readCancelAtPeriodEnd(subscription),
      eventTimestamp,
    });
    if (!applied) {
      // Row not yet created (checkout success writes it with org name/contact).
      // A pure webhook cannot invent those fields — skip until the row exists.
      console.warn('[subscription-webhook] org: subscription row not yet provisioned; skipping', {
        subscriptionId: subscription.id,
      });
      await holdUnownedEntitlingSubscription(subscription, 'org_not_provisioned', 'retry');
      return;
    }
    await resolveUnfulfilledPayment(subscription.id);
    return;
  }

  if (kind === 'coaching') {
    const email = await emailForSubscriptionCustomer(subscription);
    const userId = await resolveUserIdForCoachingSubscription(subscription, email);
    if (!userId) {
      console.warn('[subscription-webhook] coaching: could not resolve CARSI user; skipping', {
        subscriptionId: subscription.id,
      });
      await holdUnownedEntitlingSubscription(subscription, 'subscriber_unresolved', 'acknowledge');
      return;
    }
    await upsertCoachingMonthlySubscription({
      userId,
      stripeCustomerId: readCustomerId(subscription),
      stripeSubscriptionId: subscription.id,
      status: subscription.status,
      currentPeriodEnd: readCurrentPeriodEnd(subscription),
      cancelAtPeriodEnd: readCancelAtPeriodEnd(subscription),
      eventTimestamp,
    });
    await resolveUnfulfilledPayment(subscription.id);
    return;
  }

  if (kind === 'unknown') {
    console.warn('[subscription-webhook] unknown subscription plan; skipping', {
      subscriptionId: subscription.id,
      plan: subscription.metadata?.plan,
    });
    return;
  }

  // Individual membership (E1) — unchanged behaviour.
  const email = await emailForSubscriptionCustomer(subscription);
  const userId = await resolveUserIdForStripeSubscription(subscription, email);
  if (!userId) {
    console.warn('[subscription-webhook] could not resolve CARSI user; skipping', {
      subscriptionId: subscription.id,
    });
    await holdUnownedEntitlingSubscription(subscription, 'subscriber_unresolved', 'acknowledge');
    return;
  }

  await upsertSubscription({
    userId,
    stripeCustomerId: readCustomerId(subscription),
    stripeSubscriptionId: subscription.id,
    status: subscription.status,
    currentPeriodEnd: readCurrentPeriodEnd(subscription),
    cancelAtPeriodEnd: readCancelAtPeriodEnd(subscription),
    eventTimestamp,
  });
  await resolveUnfulfilledPayment(subscription.id);
}

/**
 * GP-641: re-read a subscription from Stripe and write it through the normal guarded path. Used
 * when a won dispute lifts a dispute marker, so the member's access is restored straight away
 * instead of waiting for the next invoice.
 */
export async function refreshSubscriptionFromStripe(
  stripeSubscriptionId: string,
  eventTimestamp: Date,
): Promise<void> {
  const subscription = await getStripeClient().subscriptions.retrieve(stripeSubscriptionId);
  await applySubscriptionSnapshot(subscription, eventTimestamp);
}

/**
 * Handle one subscription/invoice event. MUST be called only for event types in
 * `SUBSCRIPTION_EVENT_TYPES`. Throws on transient failure so the caller can
 * return a 5xx and let Stripe retry; returns normally on terminal/no-op cases.
 */
export async function handleSubscriptionEvent(event: Stripe.Event): Promise<void> {
  const eventTimestamp = eventCreatedToDate(event);

  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const subscription = event.data.object as Stripe.Subscription;
      await applySubscriptionSnapshot(subscription, eventTimestamp);
      // GP-625: a subscription starts when it is created already live, or when its first payment
      // confirms (Stripe's one move out of `incomplete`).
      if (
        event.type === 'customer.subscription.created' ||
        event.data.previous_attributes?.status === 'incomplete'
      ) {
        await trackStarted(subscription);
      }
      return;
    }

    case 'customer.subscription.deleted': {
      const subscription = event.data.object as Stripe.Subscription;
      // GP-625: a subscription whose first payment never confirmed did not start, so it cannot lapse.
      if (isNeverPaidSubscription(subscription.status)) return;
      await trackLapsed(subscription);
      // Prefer the canonical status; deleted subscriptions are 'canceled'.
      const status = subscription.status || 'canceled';
      const kind = subscriptionKind(subscription);

      if (kind === 'team') {
        const teamId = await resolveTeamIdForStripeSubscription(subscription);
        if (teamId && eventTimestamp) {
          const plan =
            typeof subscription.metadata?.plan === 'string'
              ? subscription.metadata.plan.trim().toLowerCase()
              : 'business_owner';
          await upsertTerminalTeamSubscriptionStatus({
            teamId,
            stripeCustomerId: readCustomerId(subscription),
            stripeSubscriptionId: subscription.id,
            status,
            seatLimit: readSubscriptionSeatQuantity(subscription),
            plan,
            eventTimestamp,
          });
        }
        return;
      }

      if (kind === 'org') {
        // The org row is provisioned with name/contact; a canceled snapshot only
        // needs the status. The id-keyed write is sticky enough here because the
        // row already exists (provisioned at checkout), and the ordering guard in
        // updateOrgSubscriptionFromStripe handles late-active-after-cancel.
        const teamId = await resolveTeamIdForOrgSubscription(subscription);
        if (teamId) {
          await updateOrgSubscriptionFromStripe({
            teamId,
            stripeCustomerId: readCustomerId(subscription),
            stripeSubscriptionId: subscription.id,
            status,
            currentPeriodEnd: readCurrentPeriodEnd(subscription),
            cancelAtPeriodEnd: readCancelAtPeriodEnd(subscription),
            eventTimestamp,
          });
        }
        return;
      }

      if (kind === 'coaching') {
        const email = await emailForSubscriptionCustomer(subscription);
        const userId = await resolveUserIdForCoachingSubscription(subscription, email);
        if (userId && eventTimestamp) {
          await upsertTerminalCoachingSubscriptionStatus({
            userId,
            stripeCustomerId: readCustomerId(subscription),
            stripeSubscriptionId: subscription.id,
            status,
            eventTimestamp,
          });
        }
        return;
      }

      if (kind === 'unknown') {
        console.warn('[subscription-webhook] deleted: unknown plan; skipping', {
          subscriptionId: subscription.id,
        });
        return;
      }

      // Individual membership (E1). Resolve the user so the cancelled row is
      // written even when this deleted event arrives before `created`. When the
      // user cannot be resolved, the route's `subscription-ended` marker (GP-641)
      // still makes any later write of this subscription `canceled`.
      const email = await emailForSubscriptionCustomer(subscription);
      const userId = await resolveUserIdForStripeSubscription(subscription, email);
      if (userId && eventTimestamp) {
        await upsertTerminalSubscriptionStatus({
          userId,
          stripeCustomerId: readCustomerId(subscription),
          stripeSubscriptionId: subscription.id,
          status,
          eventTimestamp,
        });
      }
      return;
    }

    case 'invoice.paid':
    case 'invoice.payment_failed': {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = readInvoiceSubscriptionId(invoice);
      if (!subscriptionId) {
        // A one-off (non-subscription) invoice — not ours. No-op.
        return;
      }
      // Re-fetch the authoritative subscription so status + period end reflect
      // the post-invoice truth (Stripe has already applied the state change), then
      // dispatch to the correct store by plan (applySubscriptionSnapshot routes).
      try {
        const subscription = await getStripeClient().subscriptions.retrieve(subscriptionId);
        await applySubscriptionSnapshot(subscription, eventTimestamp);
        if (event.type === 'invoice.paid') {
          await recordAttributedStage(
            parseAttributionJourneyId(subscription.metadata?.attribution_journey_id),
            'subscription',
            {
              revenueCents:
                typeof invoice.amount_paid === 'number' ? invoice.amount_paid : undefined,
              currency: invoice.currency,
              transactionId: invoice.id,
            },
          );
        }
        if (
          event.type === 'invoice.paid' &&
          invoice.billing_reason === 'subscription_cycle'
        ) {
          void trackSubscriptionLifecycleEvent({
            event: 'subscription_renewed',
            plan: planFromSubscription(subscription),
            subscriptionId: subscription.id,
            metadata: subscription.metadata,
          });
        }
      } catch (error) {
        console.error('[subscription-webhook] invoice subscription refresh failed:', error);
        throw error; // transient — let the route return 5xx so Stripe retries
      }
      return;
    }

    case 'invoice.upcoming': {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = readInvoiceSubscriptionId(invoice);
      if (!subscriptionId) return; // not a subscription renewal — not ours
      // Authoritative plan + cancel state. A lookup failure throws → 5xx → retry.
      const subscription = await getStripeClient().subscriptions.retrieve(subscriptionId);
      // Throws when the email fails, so the route reports it and Stripe retries.
      await sendUpcomingRenewalReminder({
        invoice,
        subscription,
        kind: subscriptionKind(subscription),
      });
      return;
    }

    default:
      // Not a subscription event — caller guards with isSubscriptionEvent().
      return;
  }
}
