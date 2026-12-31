import { randomUUID } from 'node:crypto';

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { withLockedEnrollment } from '@/lib/server/enrollment-row-lock';
import {
  deliveryView,
  isTracked,
  NO_ATTEMPT,
  SEND_EVIDENCE,
  trackedNow,
  DETAILS_CHANGED,
  UNTRACKED,
} from '@/lib/server/iicrc-cec-delivery-state';
import {
  addRenewalSubmissionNote,
  type LogCommunicationParams,
  logRenewalCommunication,
  type ReportedDetails,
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

/**
 * A report known to have gone settles the submission for good, whatever became of any other
 * attempt. It is looked for before every decision, so a later failure, a "not sent" answer or a
 * new send can never reopen it.
 */
async function settleProven(tx: Tx, row: SubmissionState | null): Promise<SubmissionState | null> {
  if (!row || row.status === 'sent') return row;
  const went = await tx.lmsIicrcCecCommunication.findFirst({
    where: {
      submissionId: row.id,
      kind: 'iicrc_submission',
      direction: 'outbound',
      deliveryStatus: { in: ['sent', 'delivered'] },
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  if (!went) return row;
  await settleSent(tx, row.id, went.id);
  return submissionState({ id: row.id }, tx);
}

function locked<T>(
  enrollmentId: string,
  fn: (tx: Tx, row: SubmissionState | null) => Promise<T>
): Promise<T> {
  return prisma.$transaction((tx) =>
    withLockedEnrollment(tx, { enrollmentId, require: 'revoke' }, async () => {
      // An older server does not take the enrolment lock, so hold the row itself as well.
      await tx.$queryRaw`
        SELECT id FROM lms_iicrc_cec_submissions
        WHERE enrollment_id = ${enrollmentId}::uuid FOR UPDATE`;
      return fn(tx, await settleProven(tx, await submissionState({ enrollmentId }, tx)));
    })
  );
}

/** Move the renewal workflow along with the email, unless staff have already taken it further. */
async function moveWorkflow(tx: Tx, id: string, to: SubmissionState['status']): Promise<void> {
  const from = ['pending', 'failed', 'skipped'];
  // "Sent" cannot stand once the email is known not to have gone.
  await setRenewalStatus(id, to, { from: to === 'failed' ? [...from, 'sent'] : from }, tx);
}

/** An email written by older code did not keep these beside it. */
const NOT_KEPT = { cecHours: null, iicrcDiscipline: null, iicrcMemberNumber: null };

/** No email. A record that states new details never keeps the text or attempt of an earlier one. */
const NO_EMAIL = {
  emailSubject: null,
  emailTextBody: null,
  emailHtmlBody: null,
  ccEmails: null,
  attemptId: null,
  handedOverAt: null,
  sentAt: null,
  providerMessageId: null,
} satisfies SubmissionData;

/**
 * Rest the submission on this email, which went. The submission may by now hold what a later
 * attempt reported, so everything is taken from what this email itself said. What is not known is
 * left empty, never filled from another email.
 */
async function settleSent(tx: Tx, id: string, attemptId: string): Promise<void> {
  const went = await tx.lmsIicrcCecCommunication.findUniqueOrThrow({ where: { id: attemptId } });
  const sentAt = went.sentAt ?? went.createdAt;
  await tx.lmsIicrcCecSubmission.update({
    where: { id },
    data: {
      ...((went.reported ?? NOT_KEPT) as Partial<ReportedDetails>),
      initiatedByAdminEmail: went.initiatedByAdminEmail,
      emailSubject: went.subject,
      emailTextBody: went.textBody,
      emailHtmlBody: went.htmlBody,
      ccEmails: went.ccEmails,
      status: 'sent',
      failureReason: null,
      sentAt,
      providerMessageId: went.providerMessageId,
      attemptId,
      handedOverAt: sentAt,
      ...trackedNow(),
    },
  });
  await moveWorkflow(tx, id, 'sent');
}

/**
 * Record that nothing has been sent yet, and why. Never touches a row whose email went or may have
 * gone; `recorded` is then false and `status` says how the row stands.
 */
export async function recordUnsent(
  enrollmentId: string,
  data: SubmissionData & { status: 'pending' | 'failed' | 'skipped' },
  /** What this record now states, when it is being prepared afresh. */
  details: ReportedDetails | null = null,
  /** For a first record. Without it, an enrolment with no record is left without one. */
  create?: { studentId: string; courseId: string }
): Promise<{ id: string; status: IicrcCecSubmissionStatus; recorded: boolean } | null> {
  return locked(enrollmentId, async (tx, row) => {
    if (row && mayHaveGone(row)) return { id: row.id, status: row.status, recorded: false };
    if (row) {
      await tx.lmsIicrcCecSubmission.update({
        where: { id: row.id },
        data: { ...(details && { ...details, ...NO_EMAIL }), ...data, ...trackedNow() },
      });
      await moveWorkflow(tx, row.id, data.status);
      return { id: row.id, status: data.status, recorded: true };
    }
    if (!create || !details) return null;
    const { id } = await tx.lmsIicrcCecSubmission.create({
      data: {
        ...create,
        ...details,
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

/** Staff can answer for an email only well after this, so an email this late might be a second one. */
const HAND_OVER_WITHIN_MS = 30_000;

/**
 * Why a claimed send must not go now, or null when it may. It must be handed over by `notAfter`.
 * The learner's record is read again here, so the report that goes is the one that was still true
 * the moment before. A change after this cannot be caught: the email is already on its way.
 */
export async function sendRefusal(
  enrollmentId: string,
  claim: { attemptId: string; handedOverAt: Date },
  stillTrue: (tx: Tx) => Promise<boolean>
): Promise<{ refusal: string | null; notAfter: Date }> {
  const notAfter = new Date(claim.handedOverAt.getTime() + HAND_OVER_WITHIN_MS);
  const refusal = await locked(enrollmentId, async (tx, row) => {
    if (row?.attempt !== claim.attemptId || row.status !== 'unconfirmed') return 'send_superseded';
    if (new Date() > notAfter) return 'too_late';
    return (await stillTrue(tx)) ? null : DETAILS_CHANGED;
  });
  return { refusal, notAfter };
}

export type SendOutcome =
  | { status: 'sent'; messageId: string | null }
  | { status: 'failed'; reason: string }
  | { status: 'unconfirmed' };

/**
 * Write down how one attempt ended, and return how the submission now stands. A refusal or silence
 * about an older attempt goes on that attempt's own message only. "It went" counts whichever
 * attempt it is about, even while a newer email is still unclear, unless another is already known
 * to have gone. `counts` says whether this attempt is the one the submission rests on.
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
        const message = await tx.lmsIicrcCecCommunication.findUniqueOrThrow({
          where: { id: attemptId },
          select: { createdAt: true, deliveryStatus: true },
        });
        const note = (data: Prisma.LmsIicrcCecCommunicationUpdateInput) =>
          tx.lmsIicrcCecCommunication.update({ where: { id: attemptId }, data });

        if (outcome.status === 'sent') {
          await note({
            deliveryStatus: 'sent',
            failureReason: null,
            providerMessageId: outcome.messageId,
            sentAt: (latest && row.handedOverAt) || message.createdAt,
          });
          const counts = latest || row.status !== 'sent';
          if (counts) await settleSent(tx, row.id, attemptId);
          return { status: 'sent', counts };
        }

        // Staff have already answered for this email. Only "it went" can add to that.
        if (latest && row.status !== 'unconfirmed') return { status: row.status, counts: true };
        const failed = outcome.status === 'failed';
        const failureReason = failed ? outcome.reason : 'delivery_unconfirmed';
        // A message that staff said did not go can still learn why. One known to have gone keeps that.
        const wentAlready = ['sent', 'delivered'].includes(message.deliveryStatus);
        if (message.deliveryStatus === 'pending' || (failed && !wentAlready)) {
          await note({
            deliveryStatus: failed ? 'failed' : 'pending',
            failureReason,
            providerMessageId: null,
            sentAt: null,
          });
        }
        if (!latest) return { status: row.status, counts: false };
        if (failed) {
          await tx.lmsIicrcCecSubmission.update({
            where: { id: row.id },
            data: {
              status: 'failed',
              failureReason,
              sentAt: null,
              providerMessageId: null,
              ...trackedNow(),
            },
          });
          await moveWorkflow(tx, row.id, 'failed');
        }
        return { status: outcome.status, counts: true };
      });
    } catch (e) {
      console.error('[iicrc-cec] could not record the outcome', attemptId, attempt, e);
      // Whether the record rests on this email is not known, so the learner is not told about it.
      if (attempt === 3) return { status: 'unconfirmed', counts: false };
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
    if (!row) return 'conflict';
    // The same answer again, for example after a dropped reply. It counts only for the email the
    // record rests on: that one, or an older send with no message of its own that staff answered.
    const restsOnIt =
      row.attempt === attempt || (row.attempt === NO_ATTEMPT && attempt.startsWith(UNTRACKED));
    if (answer === 'sent' && row.status === 'sent' && restsOnIt) return 'recorded';
    if (row.attempt !== attempt) return 'conflict';
    if (!row.view.needs_delivery_check) return 'conflict';
    const result =
      answer === 'sent'
        ? // Handed over is when it went. For an older row that time is not known, so none is given.
          { status: 'sent', sentAt: row.tracked ? row.handedOverAt : row.sentAt, failureReason: null }
        : {
            status: 'failed',
            sentAt: null,
            failureReason: 'staff_confirmed_not_sent',
            providerMessageId: null,
          };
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
          ...(answer === 'not_sent' ? { providerMessageId: null } : {}),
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
