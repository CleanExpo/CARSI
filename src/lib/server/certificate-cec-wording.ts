import {
  certificateCecWording,
  type CertificateCecWording,
} from '@/lib/certificate/certificate-cec-wording';
import { type CompletionDates, resolveCourseCredit } from '@/lib/server/course-cec-hours';

/**
 * Certificate IICRC and CEC wording for one completed course, read from the approvals register by
 * slug (GP-757). This is the one place a certificate's IICRC wording is decided: the printed
 * certificate, the on-screen certificate and the public verify payload all call it. The DB
 * `cecHours` column and the course's discipline code are never consulted. The completion dates are
 * required, so no caller can print a credit for a course finished after its approval lapsed.
 */
export function certificateCecWordingForCourse(
  slug: string | null | undefined,
  enrollment: CompletionDates
): CertificateCecWording {
  return certificateCecWording(
    resolveCourseCredit({ slug, enrollment, use: 'certificate' }).earnedHours
  );
}
