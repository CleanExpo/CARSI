import { prisma } from '@/lib/prisma';
import { getAppOrigin } from '@/lib/server/app-url';

import { isUuidParam } from '@/lib/server/uuid-param';

import { certificateHolderDisplayName } from '@/lib/server/certificate-name';
import {
  buildCompletionCertificatePdf,
  completionCertificateDataFromEnrollment,
} from '@/lib/server/certificate-pdf';
import { certificateIssuedDay, resolveCourseCredit } from '@/lib/server/course-cec-hours';
import { certificateCecWordingForCourse } from '@/lib/server/certificate-cec-wording';
import type { CertificateDay } from '@/lib/certificate/certificate-day';
import type { CertificateCecWording } from '@/lib/certificate/certificate-cec-wording';

/** Public verification JSON (matches CredentialVerificationCard + certificate preview). */
export type PublicCredentialJson = {
  credential_id: string;
  valid: boolean;
  status: string;
  student_name: string;
  course_title: string;
  iicrc_discipline: string;
  cec_hours: number;
  issued_date: CertificateDay;
  issuing_organisation: string;
  verification_url: string;
  cppp40421_unit_code?: string;
  /** The day of the first completion: the one `cec_hours` was earned by. */
  completed_at?: CertificateDay;
  /** A later completion of the same course, when there was one. It does not change the credit. */
  completed_again_at?: CertificateDay;
  discipline?: string;
  /** Certificate IICRC and CEC wording from the approvals register (GP-757). */
  certificate_wording: CertificateCecWording;
};

/**
 * Lookup a completed enrollment by id and return verification payload (no auth).
 */
export async function getPublicCredentialJson(
  credentialId: string,
  origin: string
): Promise<PublicCredentialJson | null> {
  if (!isUuidParam(credentialId) || !process.env.DATABASE_URL?.trim()) return null;

  const row = await prisma.lmsEnrollment.findFirst({
    where: {
      id: credentialId,
      status: 'completed',
      completedAt: { not: null },
    },
    include: {
      student: { select: { fullName: true, email: true } },
      course: true,
    },
  });
  if (!row) return null;

  const studentName = certificateHolderDisplayName(row.student);
  const credit = resolveCourseCredit({
    slug: row.course.slug,
    enrollment: row,
    use: 'certificate',
  });
  const disc = row.course.iicrcDiscipline?.trim() || '—';

  return {
    credential_id: row.id,
    valid: true,
    status: 'issued',
    student_name: studentName,
    course_title: row.course.title,
    iicrc_discipline: disc,
    cec_hours: credit.earnedHours ?? 0,
    issued_date: certificateIssuedDay(row)!,
    issuing_organisation: 'CARSI Learning',
    verification_url: `${origin.replace(/\/$/, '')}/verify/credential/${row.id}`,
    // The first completion. `issued_date` belongs to the latest one, or to an older download.
    completed_at: credit.completedDay!,
    ...(credit.completedAgainDay ? { completed_again_at: credit.completedAgainDay } : {}),
    discipline: row.course.iicrcDiscipline ?? undefined,
    certificate_wording: certificateCecWordingForCourse(row.course.slug, row),
  };
}

export async function getPublicCredentialPdfBuffer(
  credentialId: string
): Promise<{ ok: true; pdf: Uint8Array; filename: string } | { ok: false; reason: 'not_found' }> {
  if (!isUuidParam(credentialId) || !process.env.DATABASE_URL?.trim()) {
    return { ok: false, reason: 'not_found' };
  }

  const row = await prisma.lmsEnrollment.findFirst({
    where: {
      id: credentialId,
      status: 'completed',
      completedAt: { not: null },
    },
    include: {
      student: { select: { fullName: true, email: true } },
      course: {
        select: {
          title: true,
          slug: true,
          iicrcDiscipline: true,
          shortDescription: true,
          description: true,
          meta: true,
          durationHours: true,
          level: true,
        },
      },
    },
  });
  if (!row) return { ok: false, reason: 'not_found' };

  const origin = getAppOrigin();
  const pdf = await buildCompletionCertificatePdf(
    completionCertificateDataFromEnrollment(
      {
        id: row.id,
        completedAt: row.completedAt!,
        firstCompletedAt: row.firstCompletedAt,
        certificateIssuedAt: row.certificateIssuedAt,
        student: row.student,
        course: row.course,
      },
      origin
    )
  );

  return {
    ok: true,
    pdf,
    filename: `carsi-certificate-${row.course.slug}.pdf`,
  };
}
