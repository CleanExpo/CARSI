import type { Prisma } from '@/generated/prisma/client';
import type { DeliveryView } from '@/types/iicrc-renewal';

/**
 * GP-912: the one reading of "has this submission's email gone?". Every screen and every sender
 * uses it, so a row that may have gone is never shown as failed in one place and sent in another.
 */

/** A send in progress is also `unconfirmed`. Far longer than a send takes, so past it one is stuck. */
export const SEND_IN_PROGRESS_MS = 2 * 60 * 1000;

/** Stands in for the attempt id where no tracked send has been made. */
export const UNTRACKED_ATTEMPT = 'before-tracking';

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
  sendTracked: true,
  emailTextBody: true,
  providerMessageId: true,
  communications: { where: HANDED_OVER, select: { id: true }, take: 1 },
} satisfies Prisma.LmsIicrcCecSubmissionSelect;

type SendEvidence = {
  status: string;
  attemptId: string | null;
  handedOverAt: Date | null;
  updatedAt: Date;
  sendTracked: boolean;
  emailTextBody: string | null;
  providerMessageId: string | null;
  communications: { id: string; kind?: string; deliveryStatus?: string; textBody?: string | null }[];
};

/**
 * The older code wrote `failed` after a timeout, after a database error that followed a successful
 * send, and left `pending` when it stopped half-way. None of those can be told apart from an email
 * that never went, so each needs one look by staff. `skipped` was normally written before anything
 * was sent, so it counts only when something shows an email was made.
 */
function sentBeforeTracking(row: SendEvidence): boolean {
  if (row.sendTracked) return false;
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

/** The same rule as a query: rows staff may have to settle. */
export const UNSETTLED: Prisma.LmsIicrcCecSubmissionWhereInput = {
  OR: [
    { status: 'unconfirmed' },
    { sendTracked: false, status: { in: ['pending', 'failed'] } },
    {
      sendTracked: false,
      status: 'skipped',
      OR: [
        { emailTextBody: { not: null } },
        { providerMessageId: { not: null } },
        { communications: { some: HANDED_OVER } },
      ],
    },
  ],
};

export function deliveryView(row: SendEvidence, now = Date.now()): DeliveryView {
  const status = sentBeforeTracking(row) ? 'unconfirmed' : row.status;
  const checkAt = (row.handedOverAt ?? row.updatedAt).getTime() + SEND_IN_PROGRESS_MS;
  return {
    status,
    delivery_attempt: row.attemptId ?? UNTRACKED_ATTEMPT,
    needs_delivery_check: status === 'unconfirmed' && now >= checkAt,
    delivery_check_at: status === 'unconfirmed' && now < checkAt ? new Date(checkAt).toISOString() : null,
  };
}
