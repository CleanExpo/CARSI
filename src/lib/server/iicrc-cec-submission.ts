import { randomUUID } from 'node:crypto';

import type { Prisma } from '@/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { getAppOrigin } from '@/lib/server/app-url';
import { canIssueCertificate, certificateHolderDisplayName } from '@/lib/server/certificate-name';
import {
  buildCompletionCertificatePdf,
  completionCertificateDataFromEnrollment,
} from '@/lib/server/certificate-pdf';
import {
  isCloudinaryConfigured,
  uploadCertificatePdfToCloudinary,
} from '@/lib/server/cloudinary-upload';
import { type CertificateDay, formatCertificateDay } from '@/lib/certificate/certificate-day';
import { type CourseCredit, resolveCourseCredit } from '@/lib/server/course-cec-hours';
import { sendEmail, type SendEmailResult } from '@/lib/server/email';
import { isRevokedStatus } from '@/lib/server/enrollment-access';
import { markCertificateIssued, syncEnrollmentCompletion } from '@/lib/server/enrollment-service';
import {
  getIicrcCecSubmissionEmail,
  isIicrcCecAutoSubmitEnabled,
} from '@/lib/server/iicrc-cec-config';
import {
  buildIicrcCecSubmissionHtml,
  buildIicrcCecSubmissionSubject,
  buildIicrcCecSubmissionText,
  buildTechnicianCecReceiptHtml,
  buildTechnicianCecReceiptText,
  type IicrcCecSubmissionEmailContent,
} from '@/lib/server/iicrc-cec-email';

import {
  addRenewalSubmissionNote,
  logRenewalCommunication,
} from '@/lib/server/iicrc-renewal-communication';

type LoadedEnrollment = NonNullable<Awaited<ReturnType<typeof loadEnrollmentForSubmission>>>;

/**
 * `unconfirmed` means the email was handed to the mail provider and may have arrived. It is written
 * just BEFORE the send, so a crash, a timeout or a failed database write afterwards leaves it in
 * place. Nothing sends it again until a staff member has checked and said it did not go.
 */
export type IicrcCecSubmissionStatus = 'pending' | 'unconfirmed' | 'sent' | 'failed' | 'skipped';

/** The IICRC has this submission, or may have it. */
const MAY_HAVE_GONE = ['sent', 'unconfirmed'];

/** A send in progress is also `unconfirmed`. Far longer than a send takes, so past it one is stuck. */
const SEND_IN_PROGRESS_MS = 2 * 60 * 1000;

export type ProcessIicrcCecSubmissionOptions = {
  initiatedByAdminEmail?: string | null;
  /** Admin-initiated send bypasses IICRC_CEC_AUTO_SUBMIT=false. */
  forceSend?: boolean;
  /** Admin payload override — persisted to learner profile when provided. */
  iicrcMemberNumber?: string | null;
  /** Admin payload override for CEC hours on this submission. */
  cecHoursOverride?: number | null;
  /** A staff member checked the mail provider and an `unconfirmed` email did not go. */
  confirmedNotSent?: boolean;
};

function emailFromAddress(): string {
  return process.env.EMAIL_FROM?.trim() || 'CARSI Learning <noreply@carsi.com.au>';
}

export type IicrcCecSubmissionRow = {
  id: string;
  enrollment_id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  course_title: string;
  course_slug: string;
  status: IicrcCecSubmissionStatus;
  renewal_status: string;
  initiated_by_admin_email: string | null;
  communication_count: number;
  cec_hours: number | null;
  iicrc_discipline: string | null;
  iicrc_member_number: string | null;
  recipient_email: string;
  sent_at: string | null;
  failure_reason: string | null;
  provider_message_id: string | null;
  created_at: string;
  /** The email may have gone and is no longer being sent: staff must check before anything else. */
  needs_delivery_check: boolean;
};

async function loadEnrollmentForSubmission(enrollmentId: string) {
  return prisma.lmsEnrollment.findUnique({
    where: { id: enrollmentId },
    include: {
      student: {
        select: {
          id: true,
          email: true,
          fullName: true,
          iicrcMemberNumber: true,
        },
      },
      course: {
        select: {
          id: true,
          title: true,
          slug: true,
          iicrcDiscipline: true,
          cecHours: true,
          shortDescription: true,
          description: true,
          meta: true,
          level: true,
        },
      },
    },
  });
}

function emailContentFromEnrollment(
  row: LoadedEnrollment,
  claim: {
    hours: number;
    completedDay: CertificateDay;
    completedAgainDay: CertificateDay | null;
  }
): IicrcCecSubmissionEmailContent {
  const origin = getAppOrigin();
  const studentName = certificateHolderDisplayName(row.student);
  return {
    studentName,
    studentEmail: row.student.email,
    iicrcMemberNumber: row.student.iicrcMemberNumber,
    courseTitle: row.course.title,
    iicrcDiscipline: row.course.iicrcDiscipline?.trim() || '—',
    cecHours: claim.hours,
    completedDate: formatCertificateDay(claim.completedDay),
    completedAgainDate: claim.completedAgainDay
      ? formatCertificateDay(claim.completedAgainDay)
      : null,
    credentialId: row.id,
    verificationUrl: `${origin}/verify/credential/${row.id}`,
  };
}

/**
 * REGISTRY-ONLY, FAIL-CLOSED (licence-critical, GP-498). The CEC hours and completion date emailed
 * to the IICRC and written onto the submission record: the approval on the register that covered
 * the day this learner finished. Never the stale DB `cecHours`, never an admin override, never a
 * course finished outside an approval, and never the allowance made for older certificates. The
 * course's status today does not matter, so credit earned under an approval can still be sent
 * while its renewal is pending.
 */
function claimForEnrollment(enrollment: LoadedEnrollment): CourseCredit {
  return resolveCourseCredit({ slug: enrollment.course.slug, enrollment, use: 'claim' });
}

async function applySubmissionOverrides(
  enrollment: LoadedEnrollment,
  options?: ProcessIicrcCecSubmissionOptions
): Promise<LoadedEnrollment> {
  const member = options?.iicrcMemberNumber?.trim();
  let row = enrollment;

  if (member && row.student.iicrcMemberNumber !== member) {
    await prisma.lmsUser.update({
      where: { id: row.studentId },
      data: { iicrcMemberNumber: member },
    });
    row = {
      ...row,
      student: { ...row.student, iicrcMemberNumber: member },
    };
  }

  return row;
}

type SubmissionData = Prisma.LmsIicrcCecSubmissionUncheckedUpdateManyInput;
type SubmissionState = { id: string; status: IicrcCecSubmissionStatus };

async function submissionState(enrollmentId: string): Promise<SubmissionState | null> {
  const row = await prisma.lmsIicrcCecSubmission.findUnique({
    where: { enrollmentId },
    select: { id: true, status: true },
  });
  return row && { id: row.id, status: row.status as IicrcCecSubmissionStatus };
}

/**
 * Record that nothing has been sent yet, and why. Never touches a row whose email went or may have
 * gone, whoever sent it, and returns the row as it stands.
 */
async function recordUnsent(
  enrollment: LoadedEnrollment,
  data: SubmissionData & { status: 'pending' | 'failed' | 'skipped' },
  initiatedByAdminEmail: string | null
): Promise<SubmissionState> {
  await prisma.lmsIicrcCecSubmission.updateMany({
    where: { enrollmentId: enrollment.id, status: { notIn: MAY_HAVE_GONE } },
    data: { ...data, initiatedByAdminEmail: initiatedByAdminEmail ?? undefined },
  });
  const existing = await submissionState(enrollment.id);
  if (existing) return existing;
  try {
    const { id } = await prisma.lmsIicrcCecSubmission.create({
      data: {
        id: randomUUID(),
        enrollmentId: enrollment.id,
        studentId: enrollment.studentId,
        courseId: enrollment.courseId,
        recipientEmail: getIicrcCecSubmissionEmail(),
        technicianEmail: enrollment.student.email,
        iicrcDiscipline: enrollment.course.iicrcDiscipline,
        iicrcMemberNumber: enrollment.student.iicrcMemberNumber,
        initiatedByAdminEmail,
        ...data,
      } as Prisma.LmsIicrcCecSubmissionUncheckedCreateInput,
    });
    return { id, status: data.status };
  } catch (e) {
    // One row per enrolment: another send created it first.
    const other = await submissionState(enrollment.id);
    if (other) return other;
    throw e;
  }
}

/**
 * Take the one right to send this email. The database lets exactly one caller through, however many
 * ask at once. `confirmedNotSent` lets staff take it back from a send that is stuck, never from one
 * in progress.
 */
async function claimSend(
  submissionId: string,
  data: SubmissionData,
  confirmedNotSent: boolean
): Promise<boolean> {
  const { count } = await prisma.lmsIicrcCecSubmission.updateMany({
    where: {
      id: submissionId,
      OR: [{ status: { notIn: MAY_HAVE_GONE } }, ...(confirmedNotSent ? [stuckSend()] : [])],
    },
    data: { ...data, status: 'unconfirmed', renewalStatus: 'pending' },
  });
  return count === 1;
}

const stuckSend = () => ({
  status: 'unconfirmed',
  updatedAt: { lt: new Date(Date.now() - SEND_IN_PROGRESS_MS) },
});

/**
 * Write down how a send ended. If the database will not take it, the row stays `unconfirmed`, so
 * the email is checked by a person and never sent again by itself.
 */
async function recordOutcome(submissionId: string, data: SubmissionData): Promise<boolean> {
  for (let attempt = 1; ; attempt++) {
    try {
      await prisma.lmsIicrcCecSubmission.updateMany({
        where: { id: submissionId, status: 'unconfirmed' },
        data,
      });
      return true;
    } catch (e) {
      console.error('[iicrc-cec] could not record the outcome', submissionId, attempt, e);
      if (attempt === 3) return false;
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
}

/** The audit entry is written after the fact, so failing to write it must not change the outcome. */
async function logQuietly(entry: Parameters<typeof logRenewalCommunication>[0]): Promise<void> {
  await logRenewalCommunication(entry).catch((e) =>
    console.error('[iicrc-cec] audit log failed', entry.submissionId, e)
  );
}

/**
 * Queue IICRC CEC submission after course completion. The email goes at most once per enrolment.
 * Safe to call fire-and-forget from enrollment sync.
 */
export async function processIicrcCecSubmissionForEnrollment(
  enrollmentId: string,
  options?: ProcessIicrcCecSubmissionOptions
): Promise<{ status: IicrcCecSubmissionStatus; submissionId?: string }> {
  const initiatedByAdminEmail = options?.initiatedByAdminEmail?.trim() || null;
  const forceSend = options?.forceSend === true;
  const confirmedNotSent = options?.confirmedNotSent === true;
  if (!process.env.DATABASE_URL?.trim()) {
    return { status: 'skipped' };
  }

  const existing = await submissionState(enrollmentId);
  if (existing?.status === 'sent' || (existing?.status === 'unconfirmed' && !confirmedNotSent)) {
    return { status: existing.status, submissionId: existing.id };
  }

  const rawEnrollment = await loadEnrollmentForSubmission(enrollmentId);
  if (!rawEnrollment || rawEnrollment.status !== 'completed' || !rawEnrollment.completedAt) {
    return { status: 'skipped' };
  }

  const enrollment = await applySubmissionOverrides(rawEnrollment, options);
  const completedAt = enrollment.completedAt;
  const { earnedHours, completedDay, completedAgainDay } = claimForEnrollment(enrollment);
  if (!completedAt || !completedDay) {
    return { status: 'skipped' };
  }

  const skip = async (failureReason: string) => {
    const { id, status } = await recordUnsent(
      enrollment,
      { status: 'skipped', renewalStatus: 'skipped', failureReason, cecHours: earnedHours },
      initiatedByAdminEmail
    );
    return { status, submissionId: id };
  };

  if (earnedHours === null) return skip('course_not_cec_eligible');

  // A certificate must name its holder (#302). Never submit a CEC certificate
  // to IICRC addressed to an email/email-prefix; skip (retryable) until the
  // learner has a real name on file.
  if (!canIssueCertificate(enrollment.student)) return skip('missing_learner_name');

  if (!forceSend && !isIicrcCecAutoSubmitEnabled()) {
    const skipped = await skip('auto_submit_disabled');
    if (skipped.status === 'skipped') {
      await logQuietly({
        submissionId: skipped.submissionId,
        enrollmentId: enrollment.id,
        studentId: enrollment.studentId,
        courseId: enrollment.courseId,
        direction: 'outbound',
        kind: 'iicrc_submission',
        initiatedByAdminEmail,
        fromEmail: emailFromAddress(),
        toEmails: getIicrcCecSubmissionEmail(),
        subject: 'CEC submission skipped — auto-submit disabled',
        textBody: 'Automatic IICRC renewal email was not sent because auto-submit is disabled.',
        deliveryStatus: 'skipped',
        failureReason: 'auto_submit_disabled',
      });
    }
    return skipped;
  }

  const recipient = getIicrcCecSubmissionEmail();
  const ccList = [enrollment.student.email];
  const baseContent = emailContentFromEnrollment(enrollment, {
    hours: earnedHours,
    completedDay,
    completedAgainDay,
  });
  const subject = buildIicrcCecSubmissionSubject(baseContent);

  const submission = await recordUnsent(
    enrollment,
    { status: 'pending', renewalStatus: 'pending', cecHours: earnedHours, failureReason: null },
    initiatedByAdminEmail
  );

  const communication = {
    submissionId: submission.id,
    enrollmentId: enrollment.id,
    studentId: enrollment.studentId,
    courseId: enrollment.courseId,
    direction: 'outbound' as const,
    initiatedByAdminEmail,
    fromEmail: emailFromAddress(),
  };

  // Everything that can fail without an email having gone happens before the send is claimed.
  let content: IicrcCecSubmissionEmailContent;
  let pdfSize: number;
  try {
    const pdf = await buildCompletionCertificatePdf(
      completionCertificateDataFromEnrollment(
        {
          id: enrollment.id,
          completedAt,
          firstCompletedAt: enrollment.firstCompletedAt,
          certificateIssuedAt: enrollment.certificateIssuedAt,
          student: {
            email: enrollment.student.email,
            fullName: enrollment.student.fullName,
          },
          course: {
            title: enrollment.course.title,
            slug: enrollment.course.slug,
            iicrcDiscipline: enrollment.course.iicrcDiscipline,
            cecHours: earnedHours,
            shortDescription: enrollment.course.shortDescription,
            description: enrollment.course.description,
            meta: enrollment.course.meta,
            level: enrollment.course.level,
          },
        },
        getAppOrigin()
      )
    );
    pdfSize = pdf.length;

    if (!isCloudinaryConfigured()) {
      throw new Error('CLOUDINARY_NOT_CONFIGURED');
    }

    const { url: certificateDownloadUrl } = await uploadCertificatePdfToCloudinary(
      Buffer.from(pdf),
      enrollment.id
    );
    content = { ...baseContent, certificateDownloadUrl };
    await markCertificateIssued(enrollment.id);
  } catch (e) {
    const failureReason = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    console.error('[iicrc-cec] submission failed', enrollmentId, e);
    const { status } = await recordUnsent(
      enrollment,
      { status: 'failed', renewalStatus: 'failed', failureReason },
      initiatedByAdminEmail
    );
    await logQuietly({
      ...communication,
      kind: 'iicrc_submission',
      toEmails: recipient,
      ccEmails: ccList,
      subject,
      deliveryStatus: 'failed',
      failureReason,
    });
    return { status, submissionId: submission.id };
  }

  const textBody = buildIicrcCecSubmissionText(content);
  const htmlBody = buildIicrcCecSubmissionHtml(content);

  const claimed = await claimSend(
    submission.id,
    {
      recipientEmail: recipient,
      technicianEmail: enrollment.student.email,
      initiatedByAdminEmail,
      cecHours: earnedHours,
      iicrcDiscipline: enrollment.course.iicrcDiscipline,
      iicrcMemberNumber: enrollment.student.iicrcMemberNumber,
      emailSubject: subject,
      emailTextBody: textBody,
      emailHtmlBody: htmlBody,
      ccEmails: JSON.stringify(ccList),
      failureReason: null,
      sentAt: null,
      providerMessageId: null,
    },
    confirmedNotSent
  );
  if (!claimed) {
    const now = await submissionState(enrollment.id);
    return { status: now?.status ?? 'unconfirmed', submissionId: submission.id };
  }

  const sentAt = new Date();
  const result: SendEmailResult = await sendEmail({
    to: recipient,
    cc: enrollment.student.email,
    subject,
    html: htmlBody,
    text: textBody,
    replyTo: enrollment.student.email,
  }).catch((e) => {
    console.error('[iicrc-cec] send ended without an answer', enrollmentId, e);
    return { sent: false, reason: 'send_failed', mayHaveBeenSent: true };
  });

  const logged = {
    ...communication,
    kind: 'iicrc_submission' as const,
    toEmails: recipient,
    ccEmails: ccList,
    subject,
    textBody,
    htmlBody,
    attachments: [
      {
        filename: `carsi-certificate-${enrollment.course.slug}.pdf`,
        mimeType: 'application/pdf',
        sizeBytes: pdfSize,
        direction: 'outbound' as const,
      },
    ],
  };

  if (!result.sent) {
    if (result.mayHaveBeenSent) {
      await logQuietly({
        ...logged,
        deliveryStatus: 'pending',
        failureReason: 'delivery_unconfirmed',
      });
      return { status: 'unconfirmed', submissionId: submission.id };
    }
    const failureReason = result.reason ?? 'send_failed';
    const recorded = await recordOutcome(submission.id, {
      status: 'failed',
      renewalStatus: 'failed',
      failureReason,
    });
    await logQuietly({ ...logged, deliveryStatus: 'failed', failureReason });
    return { status: recorded ? 'failed' : 'unconfirmed', submissionId: submission.id };
  }

  const recorded = await recordOutcome(submission.id, {
    status: 'sent',
    renewalStatus: 'sent',
    sentAt,
    providerMessageId: result.messageId ?? null,
    failureReason: null,
  });
  await logQuietly({
    ...logged,
    deliveryStatus: 'sent',
    providerMessageId: result.messageId ?? null,
    sentAt,
  });

  const receiptSubject = `CEC submitted to IICRC — ${enrollment.course.title}`;
  const receiptText = buildTechnicianCecReceiptText(content);
  const receiptHtml = buildTechnicianCecReceiptHtml(content);

  void sendEmail({
    to: enrollment.student.email,
    subject: receiptSubject,
    html: receiptHtml,
    text: receiptText,
  })
    .then((receiptResult) =>
      logRenewalCommunication({
        ...communication,
        kind: 'technician_receipt',
        toEmails: enrollment.student.email,
        subject: receiptSubject,
        textBody: receiptText,
        htmlBody: receiptHtml,
        deliveryStatus: receiptResult.sent ? 'sent' : 'failed',
        providerMessageId: receiptResult.messageId ?? null,
        failureReason: receiptResult.sent ? null : (receiptResult.reason ?? 'send_failed'),
        sentAt: receiptResult.sent ? new Date() : null,
      })
    )
    .catch((e) => console.error('[iicrc-cec] technician receipt', e));

  return { status: recorded ? 'sent' : 'unconfirmed', submissionId: submission.id };
}

export async function retryIicrcCecSubmission(
  submissionId: string,
  options?: ProcessIicrcCecSubmissionOptions
): Promise<{
  status: IicrcCecSubmissionStatus;
}> {
  const row = await prisma.lmsIicrcCecSubmission.findUnique({
    where: { id: submissionId },
    select: { enrollmentId: true, initiatedByAdminEmail: true },
  });
  if (!row) throw new Error('SUBMISSION_NOT_FOUND');
  const result = await processIicrcCecSubmissionForEnrollment(row.enrollmentId, {
    initiatedByAdminEmail: options?.initiatedByAdminEmail ?? row.initiatedByAdminEmail,
    forceSend: true,
    confirmedNotSent: options?.confirmedNotSent,
  });
  return { status: result.status };
}

/**
 * A staff member found the `unconfirmed` email in the mail provider's log: record it as sent. False
 * when there is nothing to confirm, or the send is still in progress.
 */
export async function confirmIicrcCecSubmissionSent(
  submissionId: string,
  adminEmail: string
): Promise<boolean> {
  const row = await prisma.lmsIicrcCecSubmission.findUnique({
    where: { id: submissionId },
    select: { updatedAt: true },
  });
  if (!row) return false;
  const { count } = await prisma.lmsIicrcCecSubmission.updateMany({
    where: { id: submissionId, ...stuckSend() },
    // The row was last written when the email was handed over.
    data: { status: 'sent', renewalStatus: 'sent', sentAt: row.updatedAt, failureReason: null },
  });
  if (count === 0) return false;
  await addRenewalSubmissionNote({
    submissionId,
    authorAdminEmail: adminEmail,
    body: 'Checked with the mail provider: the email was sent. Marked as sent by hand.',
  });
  return true;
}

export type ManualIicrcSendResult = {
  status: IicrcCecSubmissionStatus;
  submissionId?: string;
  alreadySent?: boolean;
  failureReason?: string | null;
  detail?: string;
};

async function ensureEnrollmentReadyForIicrcManual(enrollmentId: string): Promise<void> {
  const row = await prisma.lmsEnrollment.findUnique({
    where: { id: enrollmentId },
    select: { status: true, completedAt: true, studentId: true, courseId: true },
  });

  // Never complete a revoked/refunded enrolment (WS3 / P0-C) — that would
  // resurrect it AND re-file the CEC with IICRC for a learner who was refunded.
  // Leaving it revoked makes the caller's `status !== 'completed'` reload check
  // throw ENROLLMENT_NOT_COMPLETED, which is the correct fail-closed outcome.
  if (!row || isRevokedStatus(row.status)) return;

  if (row.status === 'completed' && row.completedAt) return;

  // GP-432: the manual send no longer writes `completed` itself. It asks the one gated writer,
  // which completes the enrolment only when every lesson is done AND every required assessment
  // is passed (and records the first completion, GP-659). Otherwise the enrolment stays active
  // and the caller throws ENROLLMENT_NOT_COMPLETED: no CEC is filed for an unassessed learner.
  await syncEnrollmentCompletion(enrollmentId, row.studentId, row.courseId, {
    skipIicrcAutoSubmit: true,
  });
}

async function loadSubmissionFailureReason(
  submissionId: string | undefined
): Promise<string | null> {
  if (!submissionId) return null;
  const row = await prisma.lmsIicrcCecSubmission.findUnique({
    where: { id: submissionId },
    select: { failureReason: true },
  });
  return row?.failureReason ?? null;
}

export function iicrcSubmissionFailureMessage(reason: string | null | undefined): string {
  switch (reason) {
    case 'not_configured':
      return 'Email is not configured on the server. Set MAILTRAP_API_KEY and EMAIL_FROM.';
    case 'send_failed':
      return 'Email delivery failed. Check server logs and network access to send.api.mailtrap.io.';
    case 'provider_error':
    case 'resend_error':
      return 'Mailtrap rejected the email. Verify MAILTRAP_API_KEY and your verified sending domain.';
    case 'course_not_cec_eligible':
      return 'This course is not eligible for IICRC CEC submission.';
    case 'auto_submit_disabled':
      return 'IICRC auto-submit is disabled and manual send did not complete.';
    case 'missing_learner_name':
      return 'This learner has no full name on file. A certificate cannot be issued until they add their name (Profile → Full name); then retry.';
    case 'CLOUDINARY_NOT_CONFIGURED':
    case 'cloudinary_not_configured':
      return 'Certificate upload is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the server.';
    case 'delivery_unconfirmed':
      return 'An earlier email may already have reached the IICRC. Check it in the admin submissions list before sending again.';
    case 'submission_skipped':
      return 'IICRC submission was skipped. Ensure the course is complete and CEC-eligible.';
    default:
      return reason?.trim() || 'IICRC renewal email could not be sent.';
  }
}

/** Admin-triggered IICRC renewal email for a completed, CEC-eligible enrollment. */
export async function manualSendIicrcCecForEnrollment(params: {
  enrollmentId: string;
  studentId: string;
  iicrcMemberNumber?: string | null;
  cecHours?: number | null;
  initiatedByAdminEmail?: string | null;
}): Promise<ManualIicrcSendResult> {
  const enrollmentId = params.enrollmentId.trim();
  const studentId = params.studentId.trim();
  if (!enrollmentId || !studentId) throw new Error('INVALID_PARAMS');

  const iicrcMemberNumber = params.iicrcMemberNumber?.trim() || null;
  const cecHoursOverride =
    typeof params.cecHours === 'number' && Number.isFinite(params.cecHours) && params.cecHours > 0
      ? params.cecHours
      : null;

  let enrollment = await loadEnrollmentForSubmission(enrollmentId);
  if (!enrollment || enrollment.studentId !== studentId) {
    throw new Error('ENROLLMENT_NOT_FOUND');
  }

  const effectiveMember = iicrcMemberNumber || enrollment.student.iicrcMemberNumber?.trim();
  if (!effectiveMember) {
    throw new Error('IICRC_MEMBER_NUMBER_REQUIRED');
  }

  await ensureEnrollmentReadyForIicrcManual(enrollmentId);

  const reloaded = await loadEnrollmentForSubmission(enrollmentId);
  if (!reloaded || reloaded.status !== 'completed' || !reloaded.completedAt) {
    throw new Error('ENROLLMENT_NOT_COMPLETED');
  }

  enrollment = await applySubmissionOverrides(reloaded, {
    iicrcMemberNumber: effectiveMember,
    cecHoursOverride,
  });

  const existing = await submissionState(enrollmentId);
  if (existing?.status === 'sent') {
    return { status: 'sent', submissionId: existing.id, alreadySent: true };
  }
  if (existing?.status === 'unconfirmed') {
    return {
      status: 'unconfirmed',
      submissionId: existing.id,
      failureReason: 'delivery_unconfirmed',
      detail: iicrcSubmissionFailureMessage('delivery_unconfirmed'),
    };
  }

  // After the check above: what was already sent stays sent, whatever this completion earns today.
  if (claimForEnrollment(enrollment).earnedHours === null) {
    throw new Error('COURSE_NOT_CEC_ELIGIBLE');
  }

  const result = await processIicrcCecSubmissionForEnrollment(enrollmentId, {
    initiatedByAdminEmail: params.initiatedByAdminEmail,
    forceSend: true,
    iicrcMemberNumber: effectiveMember,
    cecHoursOverride,
  });

  const failureReason = await loadSubmissionFailureReason(result.submissionId);
  const detail =
    result.status === 'failed' || result.status === 'skipped'
      ? iicrcSubmissionFailureMessage(
          failureReason ?? (result.status === 'skipped' ? 'submission_skipped' : 'send_failed')
        )
      : result.status === 'unconfirmed'
        ? iicrcSubmissionFailureMessage('delivery_unconfirmed')
        : undefined;

  return {
    status: result.status,
    submissionId: result.submissionId,
    failureReason,
    detail,
  };
}

export async function getCecSubmissionSummaryForEnrollment(enrollmentId: string): Promise<{
  status: IicrcCecSubmissionStatus | null;
  sent_at: string | null;
  recipient_email: string | null;
} | null> {
  if (!process.env.DATABASE_URL?.trim()) return null;
  const row = await prisma.lmsIicrcCecSubmission.findUnique({
    where: { enrollmentId },
    select: { status: true, sentAt: true, recipientEmail: true },
  });
  if (!row) return null;
  return {
    status: row.status as IicrcCecSubmissionStatus,
    sent_at: row.sentAt?.toISOString() ?? null,
    recipient_email: row.recipientEmail,
  };
}

export async function listIicrcCecSubmissionsForAdmin(options?: {
  limit?: number;
}): Promise<IicrcCecSubmissionRow[]> {
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
  const rows = await prisma.lmsIicrcCecSubmission.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      student: { select: { email: true, fullName: true } },
      course: { select: { title: true, slug: true } },
      enrollment: { select: { firstCompletedAt: true, completedAt: true } },
    },
  });

  const submissionIds = rows.map((r) => r.id);
  const countBySubmission = new Map<string, number>();
  if (submissionIds.length > 0) {
    const countRows = await prisma.lmsIicrcCecCommunication.groupBy({
      by: ['submissionId'],
      where: { submissionId: { in: submissionIds } },
      _count: { _all: true },
    });
    for (const c of countRows) {
      countBySubmission.set(c.submissionId, c._count._all);
    }
  }

  return rows.map((r) => ({
    id: r.id,
    enrollment_id: r.enrollmentId,
    student_id: r.studentId,
    student_name: certificateHolderDisplayName(r.student),
    student_email: r.student.email,
    course_title: r.course.title,
    course_slug: r.course.slug,
    status: r.status as IicrcCecSubmissionStatus,
    renewal_status: r.renewalStatus,
    initiated_by_admin_email: r.initiatedByAdminEmail,
    communication_count: countBySubmission.get(r.id) ?? 0,
    // REGISTRY-ONLY, FAIL-CLOSED (GP-498). Show the registry-approved CEC hours for the date this
    // learner finished, not the persisted snapshot, so historical fail-open rows don't keep
    // displaying stale CEC.
    cec_hours: resolveCourseCredit({
      slug: r.course.slug,
      enrollment: r.enrollment,
      use: 'claim',
    }).earnedHours,
    iicrc_discipline: r.iicrcDiscipline,
    iicrc_member_number: r.iicrcMemberNumber,
    recipient_email: r.recipientEmail,
    sent_at: r.sentAt?.toISOString() ?? null,
    failure_reason: r.failureReason,
    provider_message_id: r.providerMessageId,
    created_at: r.createdAt.toISOString(),
    needs_delivery_check:
      r.status === 'unconfirmed' && Date.now() - r.updatedAt.getTime() > SEND_IN_PROGRESS_MS,
  }));
}

export async function getCecSubmissionsByEnrollmentIds(
  enrollmentIds: string[]
): Promise<Map<string, { status: string; sent_at: string | null }>> {
  const out = new Map<string, { status: string; sent_at: string | null }>();
  if (enrollmentIds.length === 0) return out;

  const rows = await prisma.lmsIicrcCecSubmission.findMany({
    where: { enrollmentId: { in: enrollmentIds } },
    select: { enrollmentId: true, status: true, sentAt: true },
  });
  for (const r of rows) {
    out.set(r.enrollmentId, {
      status: r.status,
      sent_at: r.sentAt?.toISOString() ?? null,
    });
  }
  return out;
}
