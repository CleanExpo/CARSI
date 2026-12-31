import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { DeliveryView } from '@/types/iicrc-renewal';

/**
 * GP-912: the one reading of "has this submission's email gone?". Every screen and every sender
 * uses it, so a row that may have gone is never shown as failed in one place and sent in another.
 */

/** A send in progress is also `unconfirmed`. Far longer than a send takes, so past it one is stuck. */
export const SEND_IN_PROGRESS_MS = 2 * 60 * 1000;

/** Names no send, so no answer about one can match it. */
export const NO_ATTEMPT = 'none';

/** Starts the name of a send the older code made, which has no message of its own. */
export const UNTRACKED = 'untracked-';

/** A send was stopped because the learner's details changed after it was claimed. */
export const DETAILS_CHANGED = 'details_changed';

let lastTracked = 0;

/**
 * Every write of a submission's delivery state carries this, to show the row is tracked. No two are
 * the same, because the database takes a write that leaves the mark as it was for the older code's.
 */
export const trackedNow = () => {
  lastTracked = Math.max(Date.now(), lastTracked + 1);
  const now = new Date(lastTracked);
  return { updatedAt: now, trackedAt: now };
};

const HANDED_OVER = {
  kind: 'iicrc_submission',
  deliveryStatus: { not: 'skipped' },
  textBody: { not: null },
} satisfies Prisma.LmsIicrcCecCommunicationWhereInput;

/** The fields `deliveryView` needs. */
export const SEND_EVIDENCE = {
  status: true,
  attemptId: true,
  handedOverAt: true,
  updatedAt: true,
  trackedAt: true,
  emailTextBody: true,
  providerMessageId: true,
  communications: { where: HANDED_OVER, select: { id: true }, take: 1 },
} satisfies Prisma.LmsIicrcCecSubmissionSelect;

type SendEvidence = {
  status: string;
  attemptId: string | null;
  handedOverAt: Date | null;
  updatedAt: Date;
  trackedAt: Date | null;
  emailTextBody: string | null;
  providerMessageId: string | null;
  communications: { id: string; kind?: string; deliveryStatus?: string; textBody?: string | null }[];
};

/**
 * Whether the older code wrote this row last. That includes an older server still running while a
 * new release starts, and one put back by a rollback.
 */
export const isTracked = (row: Pick<SendEvidence, 'trackedAt' | 'updatedAt'>): boolean =>
  row.trackedAt?.getTime() === row.updatedAt.getTime();

/**
 * The older code wrote `failed` after a timeout, after a database error that followed a successful
 * send, and left `pending` when it stopped half-way. None of those can be told apart from an email
 * that never went, so each needs one look by staff. `skipped` was normally written before anything
 * was sent, so it counts only when something shows an email was made.
 */
function mayHaveGoneUntracked(row: SendEvidence): boolean {
  if (isTracked(row)) return false;
  if (row.status !== 'skipped') return row.status !== 'sent';
  return (
    row.emailTextBody !== null ||
    row.providerMessageId !== null ||
    row.communications.some(
      (c) =>
        (c.kind ?? 'iicrc_submission') === 'iicrc_submission' &&
        c.deliveryStatus !== 'skipped' &&
        c.textBody !== null
    )
  );
}

const untracked = (): Prisma.LmsIicrcCecSubmissionWhereInput => ({
  OR: [
    { trackedAt: null },
    { NOT: { updatedAt: { equals: prisma.lmsIicrcCecSubmission.fields.trackedAt } } },
  ],
});

/** The same rule as a query: rows staff may have to settle. */
export const unsettled = (): Prisma.LmsIicrcCecSubmissionWhereInput => ({
  OR: [
    { status: 'unconfirmed' },
    { ...untracked(), status: { in: ['pending', 'failed'] } },
    {
      AND: [untracked()],
      status: 'skipped',
      OR: [
        { emailTextBody: { not: null } },
        { providerMessageId: { not: null } },
        { communications: { some: HANDED_OVER } },
      ],
    },
  ],
});

export function deliveryView(row: SendEvidence, now = Date.now()): DeliveryView {
  const tracked = isTracked(row);
  const status = mayHaveGoneUntracked(row) ? 'unconfirmed' : row.status;
  // An older server may be sending this very moment, and its last write is the only sign of it.
  const handedOver = (tracked && row.handedOverAt) || row.updatedAt;
  const checkAt = handedOver.getTime() + SEND_IN_PROGRESS_MS;
  return {
    status,
    delivery_attempt: tracked
      ? (row.attemptId ?? NO_ATTEMPT)
      : `${UNTRACKED}${row.updatedAt.toISOString()}`,
    needs_delivery_check: status === 'unconfirmed' && now >= checkAt,
    delivery_check_at: status === 'unconfirmed' && now < checkAt ? new Date(checkAt).toISOString() : null,
  };
}
