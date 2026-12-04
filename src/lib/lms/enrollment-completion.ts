/**
 * Display-side completion check for an enrolment (GP-769).
 *
 * Since GP-432 an enrolment is completed only when the server decides so: every lesson done AND
 * the required assessments passed (or an admin force-complete). That decision is stored on
 * `enrollment.status`. Screens must follow it, not the lesson percentage: "all lessons done" is
 * not "complete", and must not show a Certificate button, "Completed" or "IICRC CEC course ready"
 * while the certificate and IICRC routes still refuse the enrolment.
 *
 * Pure and client-safe. It reads the stored status only and never decides or issues anything.
 */

/**
 * The stored statuses that mean "completed": `completed`, plus the legacy `complete` token older
 * rows may still carry. Array form for a Prisma `where: { status: { in } }`; the predicate below
 * is the in-memory form. One list, so a query and a screen cannot disagree (GP-787).
 */
export const COMPLETED_ENROLLMENT_STATUS_LIST = ['completed', 'complete'] as const;

export function isEnrollmentCompleted(status: string | null | undefined): boolean {
  const s = (status ?? '').toLowerCase().trim();
  return (COMPLETED_ENROLLMENT_STATUS_LIST as readonly string[]).includes(s);
}
