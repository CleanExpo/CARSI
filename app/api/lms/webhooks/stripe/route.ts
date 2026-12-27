/**
 * POST /api/lms/webhooks/stripe
 *
 * Verifies Stripe signatures and completes course enrolment for paid checkout sessions.
 */

import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';

import { parseAttributionJourneyId } from '@/lib/analytics/event-attribution';
import {
  constructWebhookEvent,
  getStripeClient,
  isVerifiedStripeEventShape,
  resolveStripeWebhookSecret,
  webhookLivemodeMatchesApiKey,
} from '@/lib/api/stripe';
import { prisma } from '@/lib/prisma';
import { getAppOrigin } from '@/lib/server/app-url';
import { processBusinessCoachingCheckoutCompleted } from '@/lib/server/business-coaching-fulfillment';
import { processCarsiCoachingMonthlyCheckoutCompleted } from '@/lib/server/carsi-coaching-monthly-fulfillment';
import { processCcwRoadshowBookingConfirmation } from '@/lib/server/ccw-roadshow-booking-email';
import { notifyCrmEnrollmentCreated } from '@/lib/server/crm-enrollment-notify';
import { sendEnrollmentWelcomeEmail } from '@/lib/server/enrollment-email';
import {
  persistAttributedRevenueReversal,
  recordAttributedStage,
} from '@/lib/server/event-attribution';
import { hasAnalyticsConsent } from '@/lib/server/analytics-consent';
import { sendGa4PurchaseEvent } from '@/lib/server/ga4-measurement-protocol';
import { cecPackFromSession, CEC_PACK_CHECKOUT_SOURCE } from '@/lib/cec-pack/pack';
import { cecPackOwedCents, classAlreadyInPack, fulfilCecPack } from '@/lib/server/cec-pack-fulfillment';
import { ensureGuestUserFromStripeEmail } from '@/lib/server/guest-checkout';
import { sessionClaimsForUserId } from '@/lib/server/lms-auth';
import {
  PAYMENT_REVERSED,
  recordUnfulfilledPayment,
  resolveUnfulfilledPayment,
  type SubscriptionInvoiceRef,
} from '@/lib/server/payment-integrity-ledger';
import { recordPartnerReferralSale } from '@/lib/server/partner-referral-sales';
import { captureServerError } from '@/lib/server/sentry';
import { resolveStripePaymentReference } from '@/lib/server/stripe-payment-reference';
import { isDisputeWon } from '@/lib/server/stripe-revocation';
import {
  readInvoiceCreatedAt,
  readInvoiceCreatedAtFromPaymentIntent,
  readInvoiceIdFromPaymentIntent,
  readInvoiceSubscriptionId,
  readSubscriptionIdFromPaymentIntent,
} from '@/lib/server/stripe-subscription-map';
import {
  claimStripeWebhookEvent,
  markStripeWebhookEventProcessed,
  releaseStripeWebhookEventClaim,
} from '@/lib/server/stripe-webhook-idempotency';
import {
  classifyDeclaredWebhookLength,
  classifyStripeWebhookEnvelope,
  shouldRetryWebhookFulfillment,
} from '@/lib/server/stripe-webhook-policy';
import {
  handleSubscriptionEvent,
  isSubscriptionEvent,
  refreshSubscriptionFromStripe,
} from '@/lib/server/subscription-webhook';
import { fulfillCourseCheckoutForUser } from '@/lib/server/team-course-purchase';
import { checkoutAmountPaid } from '@/lib/server/checkout-payment';
import {
  applyCheckoutPaymentReversal,
  applyDisputeLost,
  applyDisputeWon,
  applySubscriptionDisputeWon,
  applySubscriptionEnded,
  applySubscriptionInvoicePaid,
  applySubscriptionPaymentReversal,
  type SubscriptionReopen,
} from '@/lib/server/seat-state';

/**
 * WS3 / GP-447 boundary note: this handler only sends the one-off course
 * `purchase` event via GA4 Measurement Protocol. It does NOT add or touch
 * any subscription_* event or subscription webhook handling — that is owned
 * by the parallel feat/gp-441-e1-annual-entitlement branch, which should
 * reuse `sendGa4MeasurementProtocolEvent` (see ga4-measurement-protocol.ts)
 * for its own subscription_started/renewed/lapsed events rather than adding
 * a second Measurement Protocol client.
 */

type StripeWebhookEventDelegate = {
  create(args: { data: { id: string; type: string } }): Promise<unknown>;
  update(args: { where: { id: string }; data: { processedAt: Date } }): Promise<unknown>;
  delete(args: { where: { id: string } }): Promise<unknown>;
  findUnique(args: {
    where: { id: string };
  }): Promise<{ processedAt: Date | null; createdAt: Date } | null>;
};

/**
 * Revoke access when a payment is reversed (refund or chargeback). Handles BOTH
 * revenue paths:
 *
 *  1. One-off course purchases — map the charge's payment intent back to the
 *     checkout session(s) whose id was stored as the enrollment paymentReference
 *     at fulfillment, and revoke those `LmsEnrollment` rows.
 *
 *  2. Subscriptions (individual, Teams, org and coaching) — a subscription
 *     invoice charge has NO checkout-session paymentReference, so path 1 is a
 *     no-op for it. Instead we follow the payment intent → invoice → subscription
 *     id and record the reversed invoice in the seat step (GP-641). When it is
 *     the member's latest payment, every linked row is written `unpaid`, and the
 *     record holds when Stripe delivers the refund before the event that writes
 *     the row, and against any later "active" snapshot, until a newer invoice is
 *     paid. Existing progress and issued
 *     certificates are RETAINED — only NEW enrolment entitlement stops.
 *
 * Idempotent under the existing StripeWebhookEvent claim: re-delivery re-applies
 * the same terminal states and never double-acts.
 */
async function handleStripeRevocation(event: Stripe.Event): Promise<void> {
  const reason = event.type === 'charge.dispute.created' ? 'disputed' : 'refunded';
  // Stripe `event.created` (seconds) is the authoritative moment this reversal was
  // true — the key for the enrolment out-of-order guard. NB: NOT `dispute.created`,
  // which is identical for a dispute's created and closed events and cannot order
  // them.
  const eventTimestamp = new Date(event.created * 1000);
  let paymentIntentId: string | null = null;
  let reversedRevenueCents = 0;
  let reversalCurrency: string | null = null;
  let providerObjectId: string | null = null;
  let revokeEntitlement = true;

  if (event.type === 'charge.refunded') {
    const charge = event.data.object as Stripe.Charge;
    // Partial refunds reduce net attribution but do not revoke course access.
    reversedRevenueCents = Math.max(0, charge.amount_refunded);
    reversalCurrency = charge.currency;
    revokeEntitlement =
      typeof charge.amount !== 'number' || charge.amount_refunded >= charge.amount;
    paymentIntentId = typeof charge.payment_intent === 'string' ? charge.payment_intent : null;
  } else {
    const dispute = event.data.object as Stripe.Dispute;
    providerObjectId = dispute.id;
    reversedRevenueCents = Math.max(0, dispute.amount);
    reversalCurrency = dispute.currency;
    paymentIntentId = typeof dispute.payment_intent === 'string' ? dispute.payment_intent : null;
  }
  if (!paymentIntentId) return;

  const stripe = getStripeClient();
  let invoiceTransactionId: string | null = null;

  // Path 2: is this a SUBSCRIPTION charge? Follow payment intent → invoice →
  // subscription id (version-tolerant). If so, revoke the membership. We do this
  // first so a subscription refund always lands even if there is no matching
  // checkout session (there never is for subscription invoices).
  try {
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {
      expand: ['invoice'],
    });
    invoiceTransactionId = readInvoiceIdFromPaymentIntent(paymentIntent);
    if (invoiceTransactionId) {
      await persistAttributedRevenueReversal(invoiceTransactionId, {
        eventId: event.id,
        providerObjectId,
        eventAt: eventTimestamp,
        reason,
        reversedRevenueCents,
        currency: reversalCurrency,
      });
    }
    const subscriptionId = readSubscriptionIdFromPaymentIntent(paymentIntent);
    if (subscriptionId && revokeEntitlement) {
      // GP-641: one step records the reversed invoice and blocks every linked row (individual,
      // Teams, org and coaching), whether or not the row exists yet.
      const { blocked } = await applySubscriptionPaymentReversal(
        subscriptionId,
        reason,
        subscriptionInvoiceRef(
          invoiceTransactionId,
          readInvoiceCreatedAtFromPaymentIntent(paymentIntent),
          'event_time',
          eventTimestamp,
          subscriptionId,
        ),
      );
      console.warn(
        `[stripe webhook] subscription reversal for subscription=${subscriptionId} (${reason}): ${blocked ? 'access blocked' : 'access unchanged (a newer paid invoice, or a won dispute, decides)'}`
      );
    }
  } catch (error) {
    // Re-throw so the route returns 5xx and Stripe retries — a subscription
    // refund we failed to apply must NOT be silently dropped (a charged-back
    // member would otherwise keep full access).
    console.error('[stripe webhook] subscription revocation lookup failed:', error);
    throw error;
  }

  // Path 1: one-off course enrolments keyed by the checkout-session reference.
  const sessions = await stripe.checkout.sessions.list({
    payment_intent: paymentIntentId,
    limit: 10,
  });
  for (const s of sessions.data) {
    const ref = resolveStripePaymentReference(s.id);
    if (!ref) continue;
    // A charge is either an invoice transaction or a one-off checkout. A single
    // Stripe event ID must map to exactly one canonical attribution key.
    if (!invoiceTransactionId) {
      await persistAttributedRevenueReversal(ref, {
        eventId: event.id,
        providerObjectId,
        eventAt: eventTimestamp,
        reason,
        reversedRevenueCents,
        currency: reversalCurrency,
      });
    }
    // GP-759: the reversal marker, the enrolments the session paid for and (full refunds) its
    // team seats are reversed together in the one seat step (seat-state.ts), so a fulfilment
    // racing this refund either sees the marker or has its seats taken back.
    if (revokeEntitlement) {
      await applyCheckoutPaymentReversal(ref, reason, eventTimestamp);
    } else {
      // A part refund settles a pack only when it covers every class the pack did not provide.
      const owedCents = await cecPackOwedCents(s);
      if (owedCents !== null && reversedRevenueCents >= owedCents) {
        await resolveUnfulfilledPayment(ref);
      }
    }
  }
}

/**
 * Re-grant access when a chargeback is resolved in the merchant's favour.
 *
 * `charge.dispute.closed` with status='won' means the customer's dispute failed —
 * they legitimately paid — so the one-off enrolment that `charge.dispute.created`
 * revoked is restored (ACCESS ONLY; no certificate re-issue, no completion
 * resurrection — see reactivateDisputeWonEnrollmentsByPaymentReference). Any
 * other close status ('lost'/'warning_closed'/…) leaves the enrolment revoked,
 * and a row a later refund downgraded to 'refunded' is never re-granted.
 *
 * SCOPE — one-off course enrolments (reverses PATH 1) and, GP-641, subscription
 * payments: the subscription's dispute marker is lifted and, unless a refund or
 * deletion still ends it, the subscription is re-read from Stripe and written
 * through the guarded path, so the member's access returns straight away (a
 * dispute win fires no subscription lifecycle event of its own).
 *
 * ORDERING — this and handleStripeRevocation are two independently-claimed
 * events with no Stripe delivery-order guarantee. The realistic hazard is a
 * charge.dispute.created that 5xx'd being RETRIED after this won-close is
 * processed; the retried created would otherwise re-revoke the row and lock out a
 * customer who WON their dispute. Closed by the enrolment out-of-order guard: we
 * pass the Stripe `event.created` timestamp so the reactivate stamps every
 * still-active row's `statusEventAt`, and the retried created's own not-stale
 * guard (statusEventAt <= its older timestamp) then skips the revoke. See
 * reactivateDisputeWonEnrollmentsByPaymentReference (mirrors subscription-store).
 *
 * Idempotent under the StripeWebhookEvent claim + the reactivate query (an
 * already-active row matches nothing; `lte`/`lt` guards make replays no-ops).
 */
/**
 * GP-641: the subscription invoice an event is about, identified by its Stripe id (access is
 * decided by invoice identity, see `subscriptionAccessBlock`). Stripe always sends the id and the
 * creation time. A missing id is stored as unknown, which blocks until a strictly newer invoice
 * is paid. A missing creation time must never help open access: a REVERSAL takes the event time
 * (it can only count as newer, so it blocks); a payment or a won dispute takes the oldest
 * possible time (it can never outrank a reversal; Stripe's latest invoice decides instead).
 */
function subscriptionInvoiceRef(
  invoiceId: string | null,
  invoiceCreatedAt: Date | null,
  missingCreatedAt: 'event_time' | 'oldest',
  eventTimestamp: Date,
  subscriptionId: string,
): SubscriptionInvoiceRef {
  if (!invoiceId || !invoiceCreatedAt) {
    console.warn(`[stripe webhook] invoice id or creation time missing for subscription=${subscriptionId}`);
  }
  const fallback = missingCreatedAt === 'event_time' ? eventTimestamp : new Date(0);
  return { id: invoiceId, createdAt: invoiceCreatedAt ?? fallback };
}

/**
 * GP-641: a step turned a blocked subscription back into one that gives access. While it was
 * blocked, guarded writes stamped the row with newer event times, so the restore must not be
 * ordered by this event's time: the subscription is re-read from Stripe and written as of now.
 */
async function restoreReopenedSubscription(subscriptionId: string, result: SubscriptionReopen): Promise<void> {
  if (result.reopened) await refreshSubscriptionFromStripe(subscriptionId, new Date());
}

async function handleDisputeWonRegrant(event: Stripe.Event): Promise<void> {
  const dispute = event.data.object as Stripe.Dispute;
  const paymentIntentId =
    typeof dispute.payment_intent === 'string' ? dispute.payment_intent : null;
  if (!paymentIntentId) return;
  if (dispute.status === 'lost') {
    // The buyer has their money back, so nothing is owed: take it off the admin list.
    const lost = await getStripeClient().checkout.sessions.list({
      payment_intent: paymentIntentId,
      limit: 10,
    });
    for (const s of lost.data) {
      const ref = resolveStripePaymentReference(s.id);
      if (ref) await applyDisputeLost(ref, new Date(event.created * 1000));
    }
  }
  if (!isDisputeWon(dispute.status)) return;

  // Authoritative ordering key — the event time, not dispute.created (identical
  // across a dispute's created/closed events).
  const eventTimestamp = new Date(event.created * 1000);
  const stripe = getStripeClient();
  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId, {
    expand: ['invoice'],
  });
  const invoiceId = readInvoiceIdFromPaymentIntent(paymentIntent);
  if (invoiceId) {
    await persistAttributedRevenueReversal(invoiceId, {
      eventId: event.id,
      providerObjectId: dispute.id,
      eventAt: eventTimestamp,
      reason: 'dispute_won',
      reversedRevenueCents: 0,
      currency: dispute.currency,
    });
  }
  const subscriptionId = readSubscriptionIdFromPaymentIntent(paymentIntent);
  if (subscriptionId) {
    const result = await applySubscriptionDisputeWon(
      subscriptionId,
      subscriptionInvoiceRef(
        invoiceId,
        readInvoiceCreatedAtFromPaymentIntent(paymentIntent),
        'oldest',
        eventTimestamp,
        subscriptionId,
      ),
    );
    await restoreReopenedSubscription(subscriptionId, result);
  }
  const sessions = await stripe.checkout.sessions.list({
    payment_intent: paymentIntentId,
    limit: 10,
  });
  for (const s of sessions.data) {
    const ref = resolveStripePaymentReference(s.id);
    if (!ref) continue;
    if (!invoiceId) {
      await persistAttributedRevenueReversal(ref, {
        eventId: event.id,
        providerObjectId: dispute.id,
        eventAt: eventTimestamp,
        reason: 'dispute_won',
        reversedRevenueCents: 0,
        currency: dispute.currency,
      });
    }
    await applyDisputeWon(ref, eventTimestamp);
  }
}

const INVALID_WEBHOOK = { error: 'Invalid webhook' } as const;

export async function GET() {
  return NextResponse.json(INVALID_WEBHOOK, { status: 405, headers: { Allow: 'POST' } });
}

export async function POST(request: NextRequest) {
  try {
    resolveStripeWebhookSecret();
  } catch {
    return NextResponse.json(
      { error: 'Stripe webhook not configured (STRIPE_WEBHOOK_SECRET).' },
      { status: 503 }
    );
  }

  const declaredLength = classifyDeclaredWebhookLength(request.headers.get('content-length'));
  if (declaredLength) {
    console.warn('[stripe webhook] rejected delivery', { reason: declaredLength });
    return NextResponse.json(INVALID_WEBHOOK, { status: 413 });
  }

  const rawBody = await request.text();
  const stripeSignature = request.headers.get('stripe-signature');
  const envelopeReject = classifyStripeWebhookEnvelope(stripeSignature, rawBody, {
    contentType: request.headers.get('content-type'),
  });
  if (envelopeReject) {
    console.warn('[stripe webhook] rejected delivery', { reason: envelopeReject });
    const status = envelopeReject === 'body_too_large' ? 413 : 400;
    return NextResponse.json(INVALID_WEBHOOK, { status });
  }

  let event: Stripe.Event;
  try {
    event = constructWebhookEvent(rawBody, (stripeSignature ?? '').trim());
  } catch {
    console.warn('[stripe webhook] signature verification failed');
    return NextResponse.json(INVALID_WEBHOOK, { status: 400 });
  }

  if (!isVerifiedStripeEventShape(event)) {
    console.warn('[stripe webhook] rejected delivery', { reason: 'invalid_event_shape' });
    return NextResponse.json(INVALID_WEBHOOK, { status: 400 });
  }

  if (!webhookLivemodeMatchesApiKey(event.livemode)) {
    console.warn('[stripe webhook] rejected delivery', { reason: 'mode_mismatch' });
    return NextResponse.json(
      { error: 'Stripe webhook not configured (mode mismatch).' },
      { status: 503 }
    );
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({ error: 'Database not configured' }, { status: 503 });
  }

  // Event-ID idempotency: claim the event before any side effects so Stripe's
  // at-least-once delivery cannot double-process (duplicate enrolments/emails).
  const stripeWebhookEvents = (
    prisma as unknown as { stripeWebhookEvent: StripeWebhookEventDelegate }
  ).stripeWebhookEvent;
  const claim = await claimStripeWebhookEvent(stripeWebhookEvents, event);
  if (!claim.claimed) {
    console.warn('[stripe webhook] duplicate event, skipped', { id: event.id, type: event.type });
    return NextResponse.json({ received: true, status: 'duplicate' });
  }

  // Mark the claim processed and acknowledge so Stripe stops retrying.
  const acknowledge = async () => {
    await markStripeWebhookEventProcessed(stripeWebhookEvents, event.id);
    return NextResponse.json({ received: true });
  };
  // Release the claim and 5xx so Stripe retries and re-processes the event.
  const retryLater = async (message: string) => {
    await releaseStripeWebhookEventClaim(stripeWebhookEvents, event.id);
    return NextResponse.json({ error: message }, { status: 500 });
  };

  try {
    if (event.type === 'charge.refunded' || event.type === 'charge.dispute.created') {
      await handleStripeRevocation(event);
      return await acknowledge();
    }

    if (event.type === 'charge.dispute.closed') {
      await handleDisputeWonRegrant(event);
      return await acknowledge();
    }

    // WS1-E1 (GP-441): individual annual membership lifecycle. Additive handlers
    // under this same signature-verified, idempotency-claimed route. A transient
    // failure throws and is caught below → 5xx → Stripe retries (single grant
    // guaranteed by the upsert keyed on the unique subscription id).
    if (isSubscriptionEvent(event.type)) {
      if (event.type === 'customer.subscription.deleted') {
        // GP-641: record the deletion before anything else, so it holds even when the row or its
        // owner does not exist yet.
        const deleted = event.data.object as Stripe.Subscription;
        await applySubscriptionEnded(deleted.id, new Date(event.created * 1000));
      }
      if (event.type === 'invoice.paid') {
        // GP-641: record the paid invoice before the snapshot is written. An invoice newer than
        // the latest refunded or charged-back one is a fresh payment and gives access again. A $0
        // invoice (trial, full discount) pays nothing and records nothing.
        const invoice = event.data.object as Stripe.Invoice;
        const paidSubscriptionId = readInvoiceSubscriptionId(invoice);
        if (paidSubscriptionId && typeof invoice.amount_paid === 'number' && invoice.amount_paid > 0) {
          const result = await applySubscriptionInvoicePaid(
            paidSubscriptionId,
            subscriptionInvoiceRef(
              typeof invoice.id === 'string' ? invoice.id : null,
              readInvoiceCreatedAt(invoice),
              'oldest',
              new Date(event.created * 1000),
              paidSubscriptionId,
            ),
          );
          await restoreReopenedSubscription(paidSubscriptionId, result);
        }
      }
      await handleSubscriptionEvent(event);
      return await acknowledge();
    }

    if (event.type !== 'checkout.session.completed') {
      return await acknowledge();
    }

    const session = event.data.object as Stripe.Checkout.Session;

    if (session.payment_status && session.payment_status !== 'paid') {
      return await acknowledge();
    }

    // GP-759: a paid roadshow or coaching checkout that could not be fulfilled is stored as
    // an unfulfilled payment (admin list), never acknowledged silently. A thrown error or a
    // failed send is retried by Stripe (each processor is idempotent per session); a terminal
    // skip such as missing metadata or email is recorded and acknowledged.
    const sourceOutcome = async (
      label: string,
      run: () => Promise<{ terminalSkip?: string; retry?: boolean }>,
    ) => {
      let outcome: { terminalSkip?: string; retry?: boolean };
      try {
        outcome = await run();
      } catch (err) {
        console.error(`[stripe webhook] ${label} fulfillment`, err);
        void captureServerError(err, { route: '/api/lms/webhooks/stripe', tags: { source: label } });
        outcome = { retry: true };
      }
      if (outcome.retry) {
        await recordUnfulfilledPayment(session.id, 'fulfilment_failed');
        return await retryLater(`${label} fulfilment failed; Stripe will retry.`);
      }
      if (outcome.terminalSkip) {
        console.warn(`[stripe webhook] ${label} not fulfilled`, { skipped: outcome.terminalSkip });
        await recordUnfulfilledPayment(session.id, 'fulfilment_failed', {
          keepResolved: outcome.terminalSkip === 'pack_classes_already_held',
        });
        return await acknowledge();
      }
      await resolveUnfulfilledPayment(session.id);
      return await acknowledge();
    };

    if (session.metadata?.source === 'carsi-ccw-roadshow') {
      return await sourceOutcome('carsi-ccw-roadshow', async () => {
        const result = await processCcwRoadshowBookingConfirmation(session, {
          appOrigin: getAppOrigin(),
        });
        if (result.sent || result.skipped === 'already_sent') return {};
        if (result.skipped === 'no_email' || result.skipped === 'invalid_metadata') {
          return { terminalSkip: result.skipped };
        }
        if (result.skipped) return {};
        // A genuine send failure: the sent-flag was not written, so a retry may send it.
        return { retry: true };
      });
    }

    if (session.metadata?.source === 'carsi-business-coaching') {
      return await sourceOutcome('carsi-business-coaching', async () => {
        const result = await processBusinessCoachingCheckoutCompleted(session, {
          appOrigin: getAppOrigin(),
        });
        if (result.skipped === 'no_email' || result.skipped === 'invalid_metadata') {
          return { terminalSkip: result.skipped };
        }
        return {};
      });
    }

    if (session.metadata?.source === 'carsi-coaching-monthly') {
      return await sourceOutcome('carsi-coaching-monthly', async () => {
        const result = await processCarsiCoachingMonthlyCheckoutCompleted(session, {
          appOrigin: getAppOrigin(),
        });
        if (result.fulfilled) return {};
        // Not a payment for this processor: nothing was owed.
        if (result.skipped === 'not_paid' || result.skipped === 'not_coaching_monthly') return {};
        // Paid but no address to fulfil to: a retry cannot fix it, so keep it for an admin.
        if (result.skipped === 'no_email') return { terminalSkip: result.skipped };
        return { retry: true };
      });
    }

    // CARSI Renewal Pack: one payment, every class in the pack. Not behind the sales flag, so a
    // paid pack is fulfilled even after the pack is taken off sale.
    if (session.metadata?.source === CEC_PACK_CHECKOUT_SOURCE) {
      return await sourceOutcome('carsi-cec-pack', async () => {
        const pack = cecPackFromSession(session.metadata);
        const buyerId = session.metadata?.student_id?.trim();
        const claims = buyerId ? await sessionClaimsForUserId(buyerId) : null;
        // Paid, but no pack or no usable account: a retry cannot fix it, so keep it for an admin.
        if (!pack) return { terminalSkip: 'unknown_pack' };
        await recordPartnerReferralSale(session, session.id, pack.id, new Date(event.created * 1000));
        if (!claims) return { terminalSkip: 'learner_unmatched' };
        try {
          const done = await fulfilCecPack({ pack, claims, session, appOrigin: getAppOrigin() });
          await recordAttributedStage(
            parseAttributionJourneyId(session.metadata?.attribution_journey_id),
            'purchase',
            {
              courseSlug: pack.id,
              revenueCents: typeof session.amount_total === 'number' ? session.amount_total : undefined,
              currency: session.currency,
              transactionId: session.id,
            }
          );
          if (done.newlyEnrolled > 0) {
            void sendGa4PurchaseEvent({
              clientId: session.id,
              analyticsConsent: hasAnalyticsConsent(session.metadata),
              courseSlug: pack.id,
              valueAud: typeof session.amount_total === 'number' ? session.amount_total / 100 : 0,
              transactionId: session.id,
            }).catch((e) => console.error('[stripe webhook] ga4 purchase event', e));
          }
          // Keep it on the admin list until someone has returned the difference.
          if (done.paidTwice > 0) return { terminalSkip: 'pack_classes_already_held' };
        } catch (e) {
          // Refunded or disputed before the classes were given. The admin list decides which: it
          // closes a refund at once, and keeps a dispute until it is won or lost. Once it is won,
          // the buyer's own success page gives the classes.
          if (e instanceof Error && e.message === PAYMENT_REVERSED) {
            return { terminalSkip: 'payment_reversed' };
          }
          throw e;
        }
        return {};
      });
    }

    const slug = session.metadata?.course_slug?.trim().toLowerCase();
    if (!slug) {
      return await acknowledge();
    }

    // GP-767: a paid sale through a partner link (?ref=ccw) is stored for settlement from the
    // verified session, before learner resolution and fulfilment. An unresolved learner cannot
    // drop it, and a failed write returns 500 before any enrolment side effect has run, so
    // Stripe's retry repeats the whole event. Idempotent upsert on the checkout session id.
    const partnerSaleRef = resolveStripePaymentReference(session.id);
    if (partnerSaleRef) {
      await recordPartnerReferralSale(session, partnerSaleRef, slug, new Date(event.created * 1000));
    }

    const studentIdMeta = session.metadata?.student_id?.trim();
    const email =
      (session.customer_email ?? session.customer_details?.email)?.trim().toLowerCase() ?? '';

    let claims = studentIdMeta ? await sessionClaimsForUserId(studentIdMeta) : null;
    if (!claims && email) {
      const user = await prisma.lmsUser.findUnique({ where: { email } });
      if (user) claims = await sessionClaimsForUserId(user.id);
    }
    if (!claims && email && session.metadata?.guest_checkout === 'true') {
      claims = await ensureGuestUserFromStripeEmail(email);
    }

    if (!claims) {
      console.warn('[stripe webhook] checkout.session.completed: could not resolve learner', {
        slug,
        hasStudentMeta: Boolean(studentIdMeta),
        hasEmail: Boolean(email),
      });
      // GP-759: no retry can create the account, so acknowledge, but keep the paid session on
      // the admin list. The buyer's own success page (confirm / guest-complete) resolves it.
      if (session.id) await recordUnfulfilledPayment(session.id, 'learner_unmatched');
      return await acknowledge();
    }

    const purchaseMode = session.metadata?.purchase_mode === 'team' ? 'team' : 'self';
    const teamSeatRaw = session.metadata?.team_seat_count;
    const teamSeatCount = teamSeatRaw ? Number.parseInt(teamSeatRaw, 10) : undefined;

    const ref = resolveStripePaymentReference(session.id);
    if (!ref) {
      console.error(
        '[stripe webhook] checkout.session.completed missing a session id — skipping fulfillment to avoid non-idempotent provisioning'
      );
      return await acknowledge();
    }

    try {
      const origin = getAppOrigin();
      const fulfilled = await fulfillCourseCheckoutForUser({
        claims,
        courseSlug: slug,
        paymentReference: ref,
        purchaseMode,
        teamSeatCount: Number.isFinite(teamSeatCount) ? teamSeatCount : undefined,
        amountPaid: checkoutAmountPaid(session),
      });
      const inPack =
        fulfilled.alreadyEnrolled && purchaseMode === 'self'
          ? await classAlreadyInPack(claims.sub, slug, ref)
          : 'no';
      // 'unknown' goes on the admin list too: a payment nobody could check must not disappear.
      if (inPack === 'no') await resolveUnfulfilledPayment(ref);
      else await recordUnfulfilledPayment(ref, 'fulfilment_failed');

      await recordAttributedStage(
        parseAttributionJourneyId(session.metadata?.attribution_journey_id),
        'purchase',
        {
          courseSlug: slug,
          revenueCents: typeof session.amount_total === 'number' ? session.amount_total : undefined,
          currency: session.currency,
          transactionId: ref,
        }
      );

      if (!fulfilled.alreadyEnrolled && fulfilled.enrollmentId && fulfilled.courseId) {
        void sendEnrollmentWelcomeEmail({
          studentId: claims.sub,
          courseSlug: slug,
          appOrigin: origin,
          payment: {
            checkout: session,
            seatCount: purchaseMode === 'team' ? teamSeatCount : undefined,
          },
        }).catch((e) => console.error('[stripe webhook] email', e));
        notifyCrmEnrollmentCreated({
          enrollmentId: fulfilled.enrollmentId,
          studentId: claims.sub,
          courseId: fulfilled.courseId,
        });

        // WS3 / GP-447: server-side `purchase` event (GA4 Measurement Protocol).
        // Never blocks fulfilment — the utility itself no-ops/swallows errors.
        // GP-732: sent only when the session records the visitor's yes to
        // analytics at checkout; never with the learner's account id.
        const valueAud = typeof session.amount_total === 'number' ? session.amount_total / 100 : 0;
        void sendGa4PurchaseEvent({
          clientId: ref,
          analyticsConsent: hasAnalyticsConsent(session.metadata),
          courseSlug: slug,
          valueAud,
          transactionId: ref,
        }).catch((e) => console.error('[stripe webhook] ga4 purchase event', e));
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (shouldRetryWebhookFulfillment(msg)) {
        // Transient/unexpected failure — return 5xx so Stripe retries instead of
        // silently dropping a paid enrolment.
        console.error('[stripe webhook] enrolment error (returning 500 so Stripe retries):', e);
        void captureServerError(e, { route: '/api/lms/webhooks/stripe', tags: { slug } });
        return await retryLater('Enrolment failed; Stripe will retry.');
      }
      // Terminal business condition — acknowledge so Stripe does not retry.
      if (msg === PAYMENT_REVERSED) {
        // Refunded: nothing is owed, and this closes the record. Disputed: it may yet be won, so it
        // stays on the admin list.
        console.warn('[stripe webhook] checkout session payment was reversed; not enrolling');
        await recordUnfulfilledPayment(ref, 'fulfilment_failed');
      } else {
        // ALREADY_ON_TEAM: the buyer paid but cannot be seated. Keep it on the admin list.
        console.warn('[stripe webhook] team purchase blocked: user on another team');
        await recordUnfulfilledPayment(ref, 'already_on_team');
      }
    }

    return await acknowledge();
  } catch (e) {
    // Unexpected failure around fulfillment — release the claim so Stripe's retry
    // can re-process this event instead of it being skipped as a duplicate.
    console.error('[stripe webhook] unexpected error (returning 500 so Stripe retries):', e);
    void captureServerError(e, {
      route: '/api/lms/webhooks/stripe',
      tags: { eventType: event.type },
    });
    return await retryLater('Stripe webhook processing failed.');
  }
}
