import { randomUUID } from 'node:crypto';

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { withLockedEnrollment } from '@/lib/server/enrollment-row-lock';
import {
  deliveryView,
  isTracked,
  SEND_EVIDENCE,
  trackedNow,
} from '@/lib/server/iicrc-cec-delivery-state';
import {
  addRenewalSubmissionNote,
  type LogCommunicationParams,
  logRenewalCommunication,
  setRenewalStatus,
} from '@/lib/server/iicrc-renewal-communication';
import type { DeliveryView } from '@/types/iicrc-renewal';

/**
 * GP-912: the only writer of a submission's delivery state.
 *
 * Each email handed to the mail provider is one attempt: its own communication row, whose id is
 * kept on the submission with the time it was handed over. Results and staff answers name the
 * attempt they are about, so one about an older email can never change a newer one.
 *
 * Every change is decided on rows read under the enrolment lock. Two sends, a staff answer, a late
 * result and a refund therefore happen one after the other, never across each other.
 */

/**
 * `unconfirmed` means the email was handed to the mail provider and may have arrived. It is written
 * just BEFORE the send, so a crash, a timeout or a failed database write afterwards leaves it in
 * place. Nothing sends it again until a staff member has checked and said it did not go.
 */
export type IicrcCecSubmissionStatus = 'pending' | 'unconfirmed' | 'sent' | 'failed' | 'skipped';

export type SubmissionState = {
  id: string;
  enrollmentId: string;
  status: IicrcCecSubmissionStatus;
  attempt: string;
  tracked: boolean;
  handedOverAt: Date | null;
  sentAt: Date | null;
  view: DeliveryView;
};

type SubmissionData = Prisma.LmsIicrcCecSubmissionUncheckedUpdateInput;
type Tx = Prisma.TransactionClient;

export async function submissionState(
  where: { id: string } | { enrollmentId: string },
  client: Tx = prisma
): Promise<SubmissionState | null> {
  const row = await client.lmsIicrcCecSubmission.findUnique({
    where,
    select: { id: true, enrollmentId: true, sentAt: true, ...SEND_EVIDENCE },
  });
  if (!row) return null;
  const view = deliveryView(row);
  return {
    id: row.id,
    enrollmentId: row.enrollmentId,
    status: view.status as IicrcCecSubmissionStatus,
    attempt: view.delivery_attempt,
    tracked: isTracked(row),
    handedOverAt: row.handedOverAt,
    sentAt: row.sentAt,
    view,
  };
}

/** The IICRC has this submission, or may have it. */
export const mayHaveGone = (row: Pick<SubmissionState, 'status'>): boolean =>
  row.status === 'sent' || row.status === 'unconfirmed';

function locked<T>(
  enrollmentId: string,
  fn: (tx: Tx, row: SubmissionState | null) => Promise<T>
): Promise<T> {
  return prisma.$transaction((tx) =>
    withLockedEnrollment(tx, { enrollmentId, require: 'revoke' }, async () =>
      fn(tx, await submissionState({ enrollmentId }, tx))
    )
  );
}

/** Move the renewal workflow along with the email, unless staff have already taken it further. */
async function moveWorkflow(tx: Tx, id: string, to: SubmissionState['status']): Promise<void> {
  const from = ['pending', 'failed', 'skipped'];
  // "Sent" cannot stand once the email is known not to have gone.
  await setRenewalStatus(id, to, { from: to === 'failed' ? [...from, 'sent'] : from }, tx);
}

/**
 * Record that nothing has been sent yet, and why. Never touches a row whose email went or may have
 * gone; `recorded` is then false and `status` says how the row stands.
 */
export async function recordUnsent(
  enrollmentId: string,
  data: SubmissionData & { status: 'pending' | 'failed' | 'skipped' },
  /** For a first record. Without it, an enrolment with no record is left without one. */
  create?: Omit<Prisma.LmsIicrcCecSubmissionUncheckedCreateInput, 'id' | 'enrollmentId'>
): Promise<{ id: string; status: IicrcCecSubmissionStatus; recorded: boolean } | null> {
  return locked(enrollmentId, async (tx, row) => {
    if (row && mayHaveGone(row)) return { id: row.id, status: row.status, recorded: false };
    if (row) {
      await tx.lmsIicrcCecSubmission.update({
        where: { id: row.id },
        data: { ...data, ...trackedNow() },
      });
      await moveWorkflow(tx, row.id, data.status);
      return { id: row.id, status: data.status, recorded: true };
    }
    if (!create) return null;
    const { id } = await tx.lmsIicrcCecSubmission.create({
      data: {
        ...create,
        ...(data as object),
        id: randomUUID(),
        enrollmentId,
        renewalStatus: data.status,
        ...trackedNow(),
      },
    });
    return { id, status: data.status, recorded: true };
  });
}

export type Claim =
  | { outcome: 'claimed'; attemptId: string; handedOverAt: Date }
  | { outcome: 'taken'; status: IicrcCecSubmissionStatus }
  | { outcome: 'out_of_date' };

/**
 * Take the one right to send this email. `stillTrue` re-reads the learner's record under the lock:
 * a report prepared from details that have since changed, or for a completion since refunded, is
 * not sent.
 */
export async function claimSend(
  enrollmentId: string,
  data: SubmissionData,
  message: LogCommunicationParams,
  stillTrue: (tx: Tx) => Promise<boolean>
): Promise<Claim> {
  return locked(enrollmentId, async (tx, row) => {
    if (!row || mayHaveGone(row)) return { outcome: 'taken', status: row?.status ?? 'skipped' };
    if (!(await stillTrue(tx))) return { outcome: 'out_of_date' };
    const attemptId = await logRenewalCommunication({ ...message, deliveryStatus: 'pending' }, tx);
    const handedOverAt = new Date();
    await tx.lmsIicrcCecSubmission.update({
      where: { id: row.id },
      data: {
        ...data,
        status: 'unconfirmed',
        attemptId,
        handedOverAt,
        ...trackedNow(),
        sentAt: null,
        providerMessageId: null,
        failureReason: null,
      },
    });
    await moveWorkflow(tx, row.id, 'pending');
    return { outcome: 'claimed', attemptId, handedOverAt };
  });
}

export type SendOutcome =
  | { status: 'sent'; messageId: string | null }
  | { status: 'failed'; reason: string }
  | { status: 'unconfirmed' };

/**
 * Write down how one attempt ended, and return how the submission now stands. A refusal or silence
 * about an older attempt goes on that attempt's own message only. "It went" counts whichever
 * attempt it is about, unless the submission is already sent or a newer email may have gone.
 * `counts` says whether this attempt is the one the submission rests on.
 *
 * If the database will not take it, the row stays `unconfirmed`, so a person checks the email and
 * it is never sent again by itself.
 */
export async function recordOutcome(
  enrollmentId: string,
  attemptId: string,
  outcome: SendOutcome
): Promise<{ status: IicrcCecSubmissionStatus; counts: boolean }> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await locked(enrollmentId, async (tx, row) => {
        if (!row) throw new Error('SUBMISSION_NOT_FOUND');
        const latest = row.attempt === attemptId;
        const waiting = latest && row.status === 'unconfirmed';
        const settles = waiting || (outcome.status === 'sent' && !mayHaveGone(row));
        // Staff have already answered for this email. Only "it went" can add to that.
        if (!settles && latest && outcome.status !== 'sent') {
          return { status: row.status, counts: true };
        }
        const failureReason =
          outcome.status === 'failed'
            ? outcome.reason
            : outcome.status === 'unconfirmed'
              ? 'delivery_unconfirmed'
              : null;
        const message = await tx.lmsIicrcCecCommunication.findUniqueOrThrow({
          where: { id: attemptId },
          select: { createdAt: true, deliveryStatus: true },
        });
        const providerMessageId = outcome.status === 'sent' ? outcome.messageId : null;
        const handedOverAt = latest ? row.handedOverAt : message.createdAt;
        const sentAt = outcome.status === 'sent' ? handedOverAt : null;
        // An older message that staff have settled keeps their answer, unless it is now known to have gone.
        if (outcome.status !== 'unconfirmed' || message.deliveryStatus === 'pending') {
          await tx.lmsIicrcCecCommunication.update({
            where: { id: attemptId },
            data: {
              deliveryStatus: outcome.status === 'unconfirmed' ? 'pending' : outcome.status,
              failureReason,
              providerMessageId,
              sentAt,
            },
          });
        }
        if (!settles) return { status: row.status, counts: latest };
        if (outcome.status !== 'unconfirmed') {
          await tx.lmsIicrcCecSubmission.update({
            where: { id: row.id },
            data: {
              status: outcome.status,
              failureReason,
              sentAt,
              providerMessageId,
              attemptId,
              handedOverAt,
              ...trackedNow(),
            },
          });
          await moveWorkflow(tx, row.id, outcome.status);
        }
        return { status: outcome.status, counts: true };
      });
    } catch (e) {
      console.error('[iicrc-cec] could not record the outcome', attemptId, attempt, e);
      if (attempt === 3) return { status: 'unconfirmed', counts: true };
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
}

export type DeliveryAnswer = 'sent' | 'not_sent';

const ANSWER_NOTE: Record<DeliveryAnswer, string> = {
  sent: 'Checked with the mail provider: the email was sent. Marked as sent by hand.',
  not_sent: 'Checked with the mail provider: the email was not sent. It can be sent again.',
};

/**
 * What a staff member found when they looked for an unclear email in the mail provider's log. The
 * decision and the note naming them are written together or not at all. `conflict` means the answer
 * is about an email that is no longer the latest, is still being sent, or is already settled.
 */
export async function answerDelivery(params: {
  submissionId: string;
  attempt: string;
  answer: DeliveryAnswer;
  adminEmail: string;
}): Promise<'recorded' | 'conflict' | 'not_found'> {
  const { submissionId, attempt, answer, adminEmail } = params;
  const found = await submissionState({ id: submissionId });
  if (!found) return 'not_found';
  return locked(found.enrollmentId, async (tx, row) => {
    if (!row || row.attempt !== attempt) return 'conflict';
    // The same answer again, for example after a dropped reply.
    if (answer === 'sent' && row.status === 'sent') return 'recorded';
    if (!row.view.needs_delivery_check) return 'conflict';
    const result =
      answer === 'sent'
        ? // Handed over is when it went. For an older row that time is not known, so none is given.
          { status: 'sent', sentAt: row.tracked ? row.handedOverAt : row.sentAt, failureReason: null }
        : { status: 'failed', sentAt: null, failureReason: 'staff_confirmed_not_sent' };
    await tx.lmsIicrcCecSubmission.update({
      where: { id: row.id },
      data: {
        ...result,
        ...trackedNow(),
        // This was about a send with no message of its own, so none is named.
        ...(row.tracked ? {} : { attemptId: null, handedOverAt: null }),
      },
    });
    await moveWorkflow(tx, row.id, answer === 'sent' ? 'sent' : 'failed');
    if (row.tracked) {
      await tx.lmsIicrcCecCommunication.update({
        where: { id: attempt },
        data: {
          deliveryStatus: result.status,
          sentAt: result.sentAt,
          failureReason: result.failureReason,
        },
      });
    }
    await addRenewalSubmissionNote(
      { submissionId: row.id, authorAdminEmail: adminEmail, body: ANSWER_NOTE[answer] },
      tx
    );
    return 'recorded';
  });
}
