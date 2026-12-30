/**
 * The calendar dates on certificates and training records.
 *
 * A completion is stored as an instant, and one instant is two different dates either side of
 * midnight. Every certificate, record and page therefore prints a day worked out here once, on
 * the server, in one stated time zone, and nothing downstream converts it again.
 *
 * UTC, because it is the zone the approvals register uses (an approval ends at 00:00 UTC on its
 * end date), so the printed day is always inside the approval that earned the credit. It is also
 * what the live server has printed until now, so reprinting a certificate does not change its date.
 *
 * This file is imported by client pages, so it holds no server code.
 */
export const CERTIFICATE_TIME_ZONE = 'UTC';

/**
 * "YYYY-MM-DD" in CERTIFICATE_TIME_ZONE. The brand means a page cannot be handed an instant or its
 * ISO text by mistake: only `certificateDay` makes one.
 */
export type CertificateDay = string & { readonly __certificateDay: true };

export function certificateDay(at: Date): CertificateDay {
  return at.toISOString().slice(0, 10) as CertificateDay;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "17 January 2027". Works on the text alone, so the reader's own time zone cannot move it. */
export function formatCertificateDay(day: CertificateDay): string {
  const [year, month, date] = day.slice(0, 10).split('-').map(Number);
  return `${date} ${MONTHS[month - 1]} ${year}`;
}
