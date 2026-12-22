import type Stripe from 'stripe';

import type { SessionClaims } from '@/lib/auth/session-jwt';
import type { CecPack } from '@/lib/cec-pack/pack';
import { prisma } from '@/lib/prisma';
import { checkoutAmountPaid } from '@/lib/server/checkout-payment';
import { notifyCrmEnrollmentCreated } from '@/lib/server/crm-enrollment-notify';
import { fulfilCecPackInStep, prepareCheckoutEnrolment } from '@/lib/server/seat-state';
import { captureServerError } from '@/lib/server/sentry';
import { sendCecPackWelcomeEmail } from '@/lib/server/transactional-email';

export type CecPackFulfilment = { newlyEnrolled: number; total: number };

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

  if (enrolled.length > 0) {
    if (enrolled.length < pack.courseSlugs.length) {
      // Checkout refuses a buyer who holds any of these classes, so a class held here was bought
      // while this checkout was open: they paid for it twice and are owed its price back.
      const error = new Error('CEC pack buyer already held a class in the pack; refund its price');
      console.error('[cec-pack]', error.message, { ref, newlyEnrolled: enrolled.length });
      void captureServerError(error, { route: 'cec-pack', tags: { packId: pack.id } });
    }
    void sendCecPackWelcomeEmail({
      studentId: claims.sub,
      packName: pack.name,
      firstCourseSlug: pack.courseSlugs[0]!,
      appOrigin,
      checkout: session,
    }).catch((e) => console.error('[cec-pack] email', e));
    for (const r of enrolled) {
      notifyCrmEnrollmentCreated({
        enrollmentId: r.enrollmentId,
        studentId: claims.sub,
        courseId: r.courseId,
      });
    }
  }
  return { newlyEnrolled: enrolled.length, total: pack.courseSlugs.length };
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
