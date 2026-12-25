import type Stripe from 'stripe';

import type { SessionClaims } from '@/lib/auth/session-jwt';
import { getStripeClient } from '@/lib/api/stripe';
import { CEC_PACK_CHECKOUT_SOURCE, cecPackFromSession, type CecPack } from '@/lib/cec-pack/pack';
import { prisma } from '@/lib/prisma';
import { checkoutAmountPaid } from '@/lib/server/checkout-payment';
import { notifyCrmEnrollmentCreated } from '@/lib/server/crm-enrollment-notify';
import { recordUnfulfilledPayment } from '@/lib/server/payment-integrity-ledger';
import { fulfilCecPackInStep, prepareCheckoutEnrolment } from '@/lib/server/seat-state';
import { captureServerError } from '@/lib/server/sentry';
import { sendCecPackWelcomeEmail } from '@/lib/server/transactional-email';

export type CecPackFulfilment = {
  newlyEnrolled: number;
  total: number;
  /** Classes this payment did not provide because the buyer already had them. Money is owed back. */
  paidTwice: number;
};

/**
 * Enrol the buyer in every class of a paid pack. The webhook and the success page both call this,
 * in either order and any number of times: the classes are written together in the one seat step
 * (all or none), a class already held is left alone, and the email goes only to the call that
 * enrolled something. Throws PAYMENT_REVERSED for a refunded or charged-back session.
 */
export async function fulfilCecPack(params: {
  pack: CecPack;
  claims: SessionClaims;
  session: Stripe.Checkout.Session;
  appOrigin: string;
}): Promise<CecPackFulfilment> {
  const { pack, claims, session, appOrigin } = params;
  const ref = session.id;
  const prepared = [];
  for (const slug of pack.courseSlugs) {
    prepared.push(await prepareCheckoutEnrolment(claims, slug, ref, 'self'));
  }

  const results = await fulfilCecPackInStep(prepared, checkoutAmountPaid(session));
  const enrolled = results.filter((r) => r !== 'already_enrolled');

  // First, before anything that can fail: a repeat enrols nothing, so it would never send these.
  if (enrolled.length > 0) {
    void sendCecPackWelcomeEmail({
      studentId: claims.sub,
      packName: pack.name,
      firstCourseSlug: pack.courseSlugs[0]!,
      appOrigin,
      checkout: session,
    })
      .then((result) => {
        if (!result.sent) throw new Error(`CEC pack email not sent: ${result.reason}`);
      })
      .catch((e) => {
        // It carries the tax invoice, so someone must know when it does not go.
        console.error('[cec-pack] email', { ref }, e);
        void captureServerError(e, { route: 'cec-pack-email', tags: { packId: pack.id } });
      });
    for (const r of enrolled) {
      notifyCrmEnrollmentCreated({
        enrollmentId: r.enrollmentId,
        studentId: claims.sub,
        courseId: r.courseId,
      });
    }
  }

  // Every class this payment provided carries its session id, on the first run and on any repeat.
  // Anything less than the whole pack means the buyer already had a class: they opened a second
  // checkout, or bought a class while this one was open. Counted on every call, so a repeat of the
  // same payment never looks like a duplicate and a duplicate never looks like a repeat.
  const provided = await prisma.lmsEnrollment.count({
    where: { studentId: claims.sub, paymentReference: ref },
  });
  const paidTwice = Math.max(0, pack.courseSlugs.length - provided);
  if (paidTwice > 0) {
    // Refund part of THIS session, by hand. A full refund of the other payment would take back
    // the classes that one provided. That part refund closes the record (stripe webhook).
    await recordUnfulfilledPayment(ref, 'fulfilment_failed', { keepResolved: true });
    const error = new Error('CEC pack payment covers classes the buyer already had');
    console.error('[cec-pack]', error.message, { ref, paidTwice });
    void captureServerError(error, { route: 'cec-pack', tags: { packId: pack.id } });
  }
  return { newlyEnrolled: enrolled.length, total: pack.courseSlugs.length, paidTwice };
}

/**
 * What a pack buyer is owed back, in cents: an even share of the price for every class this payment
 * did not provide. The whole price when it provided none. Null when the session is not a pack.
 */
export async function cecPackOwedCents(session: Stripe.Checkout.Session): Promise<number | null> {
  const pack = cecPackFromSession(session.metadata);
  if (!pack) return null;
  const provided = await prisma.lmsEnrollment.count({
    where: { studentId: session.metadata?.student_id, paymentReference: session.id },
  });
  const classes = pack.courseSlugs.length;
  return Math.ceil((pack.priceCents * (classes - provided)) / classes);
}

/** Titles of the pack classes this learner already has access to. */
export async function cecPackClassesHeld(
  studentId: string,
  courseIds: string[]
): Promise<string[]> {
  const rows = await prisma.lmsEnrollment.findMany({
    where: { studentId, courseId: { in: courseIds } },
    select: { status: true, course: { select: { title: true } } },
  });
  const { isEnrolmentAccessAllowed } = await import('@/lib/server/enrollment-access');
  return rows.filter((r) => isEnrolmentAccessAllowed(r.status)).map((r) => r.course.title);
}

/**
 * The other order: a single class paid for after a pack already provided it. 'pack' when the class
 * this payment is for sits in the learner's account under a different payment that bought a pack:
 * the caller keeps it on the admin list. 'unknown' when the lookup failed: the
 * webhook lists it for review, nothing is marked resolved, and the sale itself still succeeds.
 */
export async function classAlreadyInPack(
  studentId: string,
  courseSlug: string,
  ref: string
): Promise<'pack' | 'no' | 'unknown'> {
  try {
    const held = await prisma.lmsEnrollment.findFirst({
      where: { studentId, course: { slug: courseSlug } },
      select: { paymentReference: true },
    });
    const heldRef = held?.paymentReference;
    if (!heldRef?.startsWith('cs_') || heldRef === ref) return 'no';
    // Ask Stripe what that payment bought. Counting classes cannot tell: a pack gives only one
    // when the buyer already had the rest.
    const session = await getStripeClient().checkout.sessions.retrieve(heldRef);
    return session.metadata?.source === CEC_PACK_CHECKOUT_SOURCE ? 'pack' : 'no';
  } catch (error) {
    // Only a check for the admin list. The class is already delivered, so it never fails a sale.
    console.error('[cec-pack] could not check for a class already in a pack', { ref }, error);
    return 'unknown';
  }
}
