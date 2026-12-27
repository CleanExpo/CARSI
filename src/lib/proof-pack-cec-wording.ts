/**
 * The proof-pack's CEC lines (GP-748, GP-704). Shared by the PDF (server) and the public
 * training-record page (client), so the file imports only the approved wording.
 *
 * Use these only when the payload carries CEC fields, which it does only for courses listed in
 * data/seed/cec-approvals.json. A learner with no approved course sees none of them.
 */
import { APPROVED_FOR_IICRC_CECS_LABEL } from '@/lib/iicrc/approved-wording';
import type { ProofPackCredentialRow } from '@/types/proof-pack';

/** "Approved for IICRC CECs: 2 hours" — the hours from approved courses only. */
export function approvedCecHoursLine(hours: number): string {
  return `${APPROVED_FOR_IICRC_CECS_LABEL}: ${hours} ${hours === 1 ? 'hour' : 'hours'}`;
}

/** Heading over the per-discipline breakdown of approved hours. */
export const APPROVED_CEC_BY_DISCIPLINE_HEADING = `${APPROVED_FOR_IICRC_CECS_LABEL}, by discipline`;

/**
 * A record's dates, each named. The completion comes first because it earned any hours shown; the
 * issue date moves on every certificate download, so on its own it can fall after an approval ended.
 */
export function proofPackDates(
  row: Pick<ProofPackCredentialRow, 'completed_date' | 'completed_again_date' | 'issued_date'>
): string[] {
  return [
    `completed ${row.completed_date}`,
    ...(row.completed_again_date ? [`completed again ${row.completed_again_date}`] : []),
    `issued ${row.issued_date}`,
  ];
}
