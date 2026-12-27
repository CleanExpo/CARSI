import { PDFDocument } from 'pdf-lib';

import { CERT_ART_HEIGHT, CERT_ART_WIDTH } from '@/lib/certificate/CertificateArt';
import { type CertificateDay, formatCertificateDay } from '@/lib/certificate/certificate-day';
import { renderCertificatePng } from '@/lib/certificate/render-certificate-png';
import {
  type CompletionDates,
  certificateIssuedDay,
  resolveCourseCredit,
} from '@/lib/server/course-cec-hours';
import { certificateHolderDisplayName } from '@/lib/server/certificate-name';
import { certificateKindForCourseSlug } from '@/lib/server/carsi-workshop-access';

export type CompletionCertificateData = {
  studentName: string;
  courseTitle: string;
  /** The completion the certificate prints. */
  completedDay: CertificateDay;
  /** The instant of that completion, which decides the credit. */
  completedOn: Date;
  issuedDay?: CertificateDay;
  discipline?: string;
  /** Catalogue slug: the certificate's IICRC and CEC wording is read from the register by it. */
  courseSlug?: string | null;
  courseLevel?: string | null;
  credentialId?: string;
  certificateKind?: 'completion' | 'attendance';
};

/** Download PDF is a print of the same light certificate the on-screen preview shows. */
export async function buildCompletionCertificatePdf(
  params: CompletionCertificateData
): Promise<Uint8Array> {
  const png = await renderCertificatePng({
    studentName: params.studentName,
    courseName: params.courseTitle,
    discipline: params.discipline,
    completedDate: formatCertificateDay(params.completedDay),
    issuedDate: formatCertificateDay(params.issuedDay ?? params.completedDay),
    credentialId: params.credentialId,
    courseSlug: params.courseSlug,
    completedOn: params.completedOn,
    courseLevel: params.courseLevel,
    certificateKind: params.certificateKind,
  });

  const doc = await PDFDocument.create();
  const page = doc.addPage([CERT_ART_WIDTH / 2, CERT_ART_HEIGHT / 2]);
  const image = await doc.embedPng(png);
  page.drawImage(image, {
    x: 0,
    y: 0,
    width: page.getWidth(),
    height: page.getHeight(),
  });
  return doc.save();
}

export function completionCertificateDataFromEnrollment(
  row: CompletionDates & {
    id: string;
    completedAt: Date;
    certificateIssuedAt?: Date | null;
    student: { fullName: string | null; email: string };
    course: {
      title: string;
      slug: string;
      iicrcDiscipline?: string | null;
      cecHours?: unknown;
      shortDescription?: string | null;
      description?: string | null;
      meta?: unknown;
      durationHours?: unknown;
      level?: string | null;
    };
  },
  verificationOrigin?: string
): CompletionCertificateData {
  void verificationOrigin;
  const studentName = certificateHolderDisplayName(row.student);
  const credit = resolveCourseCredit({
    slug: row.course.slug,
    enrollment: row,
    use: 'certificate',
  });
  return {
    studentName,
    courseTitle: row.course.title,
    // The first completion: it is the one the printed credit was earned by.
    completedDay: credit.completedDay!,
    completedOn: credit.completedOn!,
    issuedDay: certificateIssuedDay(row)!,
    discipline: row.course.iicrcDiscipline?.trim() || undefined,
    courseSlug: row.course.slug,
    courseLevel: row.course.level,
    credentialId: row.id,
    certificateKind: certificateKindForCourseSlug(row.course.slug),
  };
}
