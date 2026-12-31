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
import { sendEmail, type SendEmailParams, type SendEmailResult } from '@/lib/server/email';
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
  claimSend,
  DETAILS_CHANGED,
  type IicrcCecSubmissionStatus,
  mayHaveGone,
  recordOutcome,
  recordUnsent,
  type SendOutcome,
  sendRefusal,
  submissionState,
} from '@/lib/server/iicrc-cec-attempt';
import { deliveryView, SEND_EVIDENCE, unsettled } from '@/lib/server/iicrc-cec-delivery-state';
import { logRenewalCommunication } from '@/lib/server/iicrc-renewal-communication';
import type { DeliveryView } from '@/types/iicrc-renewal';

type LoadedEnrollment = NonNullable<Awaited<ReturnType<typeof loadEnrollmentForSubmission>>>;

export type ProcessIicrcCecSubmissionOptions = {
  initiatedByAdminEmail?: string | null;
  /** Admin-initiated send bypasses IICRC_CEC_AUTO_SUBMIT=false. */
  forceSend?: boolean;
  /** The member number staff saw. The report goes only while it is still the one on file. */
  expectedMemberNumber?: string;
};

/** The most a member number can be. A longer one is a mistake in the profile. */
const MEMBER_NUMBER_MAX = 32;

function emailFromAddress(): string {
  return process.env.EMAIL_FROM?.trim() || 'CARSI Learning <noreply@carsi.com.au>';
}

export type IicrcCecSubmissionRow = DeliveryView & {
  id: string;
  enrollment_id: string;
  student_id: string;
  student_name: string;
  student_email: string;
  course_title: string;
  course_slug: string;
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
};

async function loadEnrollmentForSubmission(
  enrollmentId: string,
  client: Prisma.TransactionClient = prisma
) {
  return client.lmsEnrollment.findUnique({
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

/**
 * Everything about the learner, the course and the completion that the report states. A report is
 * sent only while this is unchanged. The certificate issue date is left out: preparing sets it.
 */
function reportedDetails(enrollment: LoadedEnrollment): string {
  const { status, completedAt, firstCompletedAt, student, course } = enrollment;
  return JSON.stringify({
    status,
    completedAt,
    firstCompletedAt,
    student,
    course,
    credit: claimForEnrollment(enrollment),
  });
}

/** The audit entry is written after the fact, so failing to write it must not change the outcome. */
async function logQuietly(entry: Parameters<typeof logRenewalCommunication>[0]): Promise<void> {
  await logRenewalCommunication(entry).catch((e) =>
    console.error('[iicrc-cec] audit log failed', entry.submissionId, e)
  );
}

type ProcessResult = { status: IicrcCecSubmissionStatus; submissionId?: string };

/**
 * Queue IICRC CEC submission after course completion. The email goes at most once per enrolment.
 * Safe to call fire-and-forget from enrollment sync.
 */
export async function processIicrcCecSubmissionForEnrollment(
  enrollmentId: string,
  options?: ProcessIicrcCecSubmissionOptions
): Promise<ProcessResult> {
  if (!process.env.DATABASE_URL?.trim()) {
    return { status: 'skipped' };
  }
  // The learner's record can change while the certificate is being made. Prepare it again then.
  for (let round = 1; round <= 3; round++) {
    const result = await prepareAndSend(enrollmentId, options);
    if (result !== 'out_of_date') return result;
  }
  const { id, status } = (await recordUnsent(enrollmentId, {
    status: 'failed',
    failureReason: 'details_kept_changing',
  }))!;
  return { status, submissionId: id };
}

async function prepareAndSend(
  enrollmentId: string,
  options?: ProcessIicrcCecSubmissionOptions
): Promise<ProcessResult | 'out_of_date'> {
  const initiatedByAdminEmail = options?.initiatedByAdminEmail?.trim() || null;
  const forceSend = options?.forceSend === true;

  const existing = await submissionState({ enrollmentId });
  if (existing && mayHaveGone(existing)) {
    return { status: existing.status, submissionId: existing.id };
  }

  const enrollment = await loadEnrollmentForSubmission(enrollmentId);
  const credit = enrollment && claimForEnrollment(enrollment);
  if (
    !enrollment ||
    enrollment.status !== 'completed' ||
    !enrollment.completedAt ||
    !credit?.completedDay
  ) {
    if (!existing || existing.status === 'skipped') {
      return { status: 'skipped', submissionId: existing?.id };
    }
    // It was completed when this record was made, and no longer is: there is nothing to try again.
    const left = await recordUnsent(enrollmentId, {
      status: 'skipped',
      failureReason: 'enrolment_not_completed',
    });
    return { status: left!.status, submissionId: left!.id };
  }
  const completedAt = enrollment.completedAt;
  const { earnedHours, completedDay, completedAgainDay } = credit;

  const memberNumber = enrollment.student.iicrcMemberNumber?.trim() || null;
  if (forceSend) {
    // Checked every time the report is prepared, because the profile can change in between.
    const refusal = memberNumberRefusal(memberNumber, options?.expectedMemberNumber);
    if (refusal) {
      if (existing?.status === 'pending') {
        await recordUnsent(enrollmentId, { status: 'failed', failureReason: refusal.message });
      }
      throw refusal;
    }
  }
  const numberTooLong = (memberNumber?.length ?? 0) > MEMBER_NUMBER_MAX;

  const details = {
    technicianEmail: enrollment.student.email,
    recipientEmail: getIicrcCecSubmissionEmail(),
    cecHours: earnedHours,
    iicrcDiscipline: enrollment.course.iicrcDiscipline,
    iicrcMemberNumber: numberTooLong ? null : memberNumber,
  };
  const record = async (
    status: 'pending' | 'failed' | 'skipped',
    failureReason: string | null = null
  ) =>
    (await recordUnsent(
      enrollment.id,
      { status, failureReason, ...(initiatedByAdminEmail ? { initiatedByAdminEmail } : {}) },
      details,
      { studentId: enrollment.studentId, courseId: enrollment.courseId }
    ))!;
  const skip = async (reason: string) => {
    const { id, status } = await record('skipped', reason);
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
        toEmails: details.recipientEmail,
        subject: 'CEC submission skipped — auto-submit disabled',
        textBody: 'Automatic IICRC renewal email was not sent because auto-submit is disabled.',
        deliveryStatus: 'skipped',
        failureReason: 'auto_submit_disabled',
      });
    }
    return skipped;
  }

  if (numberTooLong) {
    const { id, status } = await record('failed', 'IICRC_MEMBER_NUMBER_TOO_LONG');
    return { status, submissionId: id };
  }

  const recipient = details.recipientEmail;
  const ccList = [enrollment.student.email];
  const baseContent = emailContentFromEnrollment(enrollment, {
    hours: earnedHours,
    completedDay,
    completedAgainDay,
  });
  const subject = buildIicrcCecSubmissionSubject(baseContent);

  const submission = await record('pending');
  if (!submission.recorded) return { status: submission.status, submissionId: submission.id };

  const communication = {
    submissionId: submission.id,
    enrollmentId: enrollment.id,
    studentId: enrollment.studentId,
    courseId: enrollment.courseId,
    direction: 'outbound' as const,
    initiatedByAdminEmail,
    fromEmail: emailFromAddress(),
  };
  const toIicrc = {
    ...communication,
    kind: 'iicrc_submission' as const,
    toEmails: recipient,
    ccEmails: ccList,
    subject,
  };

  // Everything that can fail without an email having gone happens before the send is claimed.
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

    if (!isCloudinaryConfigured()) {
      throw new Error('CLOUDINARY_NOT_CONFIGURED');
    }

    const { url: certificateDownloadUrl } = await uploadCertificatePdfToCloudinary(
      Buffer.from(pdf),
      enrollment.id
    );
    const content: IicrcCecSubmissionEmailContent = { ...baseContent, certificateDownloadUrl };
    await markCertificateIssued(enrollment.id);

    const textBody = buildIicrcCecSubmissionText(content);
    const htmlBody = buildIicrcCecSubmissionHtml(content);
    const prepared = reportedDetails(enrollment);
    const stillTrue = async (tx: Prisma.TransactionClient) => {
      const now = await loadEnrollmentForSubmission(enrollment.id, tx);
      return now !== null && reportedDetails(now) === prepared;
    };
    const claim = await claimSend(
      enrollment.id,
      {
        ...details,
        initiatedByAdminEmail,
        emailSubject: subject,
        emailTextBody: textBody,
        emailHtmlBody: htmlBody,
        ccEmails: JSON.stringify(ccList),
      },
      {
        ...toIicrc,
        textBody,
        htmlBody,
        deliveryStatus: 'pending',
        reported: details,
      },
      stillTrue
    );
    if (claim.outcome === 'out_of_date') return 'out_of_date';
    if (claim.outcome === 'taken') return { status: claim.status, submissionId: submission.id };

    return await sendClaimed(claim, content, stillTrue, {
      enrollment,
      submissionId: submission.id,
      communication,
      email: { to: recipient, subject, html: htmlBody, text: textBody },
    });
  } catch (e) {
    // Staff see the reason, so only one of our own codes is kept. The error itself is in the log.
    const failureReason =
      e instanceof Error && e.message === 'CLOUDINARY_NOT_CONFIGURED'
        ? e.message
        : 'preparation_failed';
    console.error('[iicrc-cec] submission failed', enrollmentId, e);
    // Another send may have got through meanwhile: then this failure is not the learner's record.
    const { status, recorded } = await record('failed', failureReason);
    if (recorded) await logQuietly({ ...toIicrc, deliveryStatus: 'failed', failureReason });
    return { status, submissionId: submission.id };
  }
}

/** Send an email, and say how it ended. Anything but a clear yes or no is unclear. */
async function send(
  message: Omit<SendEmailParams, 'mustNotRepeat'>,
  notAfter: Date
): Promise<SendOutcome> {
  let result: SendEmailResult;
  try {
    result = await sendEmail({ ...message, mustNotRepeat: { notAfter } });
  } catch (e) {
    console.error('[iicrc-cec] send ended without an answer', e);
    return { status: 'unconfirmed' };
  }
  // Test mode prints the email instead of sending it, so nothing has reached anyone.
  if (result.reason === 'dev_console') return { status: 'failed', reason: 'dev_console' };
  if (result.sent) return { status: 'sent', messageId: result.messageId ?? null };
  if (result.mayHaveBeenSent) return { status: 'unconfirmed' };
  return { status: 'failed', reason: result.reason ?? 'send_failed' };
}

/**
 * The send has been claimed: hand it over and write down how it ended. Never throws. `out_of_date`
 * means the learner's record changed first, so nothing went and the report must be made again.
 */
async function sendClaimed(
  claim: { attemptId: string; handedOverAt: Date },
  content: IicrcCecSubmissionEmailContent,
  stillTrue: Parameters<typeof sendRefusal>[2],
  context: {
    enrollment: LoadedEnrollment;
    submissionId: string;
    communication: Omit<
      Parameters<typeof logRenewalCommunication>[0],
      'kind' | 'toEmails' | 'subject' | 'deliveryStatus'
    >;
    email: { to: string; subject: string; html: string; text: string };
  }
): Promise<ProcessResult | 'out_of_date'> {
  const { enrollment, submissionId, communication, email } = context;
  const learner = enrollment.student.email;
  let outcome: SendOutcome;
  try {
    // This process may have stood still since the claim, and staff may have cleared another send.
    const { refusal, notAfter } = await sendRefusal(enrollment.id, claim, stillTrue);
    outcome = refusal
      ? { status: 'failed', reason: refusal }
      : await send({ ...email, cc: learner, replyTo: learner }, notAfter);
  } catch (e) {
    console.error('[iicrc-cec] could not check the send was still wanted', submissionId, e);
    outcome = { status: 'failed', reason: 'send_check_failed' };
  }
  const { status, counts } = await recordOutcome(enrollment.id, claim.attemptId, outcome);
  if (outcome.status === 'failed' && outcome.reason === DETAILS_CHANGED && status === 'failed') {
    return 'out_of_date';
  }
  // The learner is told only about the send that the record rests on, so never twice.
  if (outcome.status === 'sent' && counts) {
    void sendReceipt(content, learner, enrollment.course.title, communication);
  }
  return { status, submissionId };
}

async function sendReceipt(
  content: IicrcCecSubmissionEmailContent,
  learner: string,
  courseTitle: string,
  communication: Parameters<typeof sendClaimed>[3]['communication']
): Promise<void> {
  const subject = `CEC submitted to IICRC — ${courseTitle}`;
  const text = buildTechnicianCecReceiptText(content);
  const html = buildTechnicianCecReceiptHtml(content);
  const outcome = await send({ to: learner, subject, html, text }, new Date(Date.now() + 30_000));
  await logQuietly({
    ...communication,
    kind: 'technician_receipt',
    toEmails: learner,
    subject,
    textBody: text,
    htmlBody: html,
    deliveryStatus: outcome.status === 'unconfirmed' ? 'pending' : outcome.status,
    providerMessageId: outcome.status === 'sent' ? outcome.messageId : null,
    failureReason:
      outcome.status === 'failed'
        ? outcome.reason
        : outcome.status === 'unconfirmed'
          ? 'delivery_unconfirmed'
          : null,
    sentAt: outcome.status === 'sent' ? new Date() : null,
  });
}

/** A send that was refused before anything was prepared. `message` is the code. */
export class IicrcSendRefused extends Error {
  constructor(
    code: string,
    readonly httpStatus: number,
    readonly detail: string
  ) {
    super(code);
    this.name = 'IicrcSendRefused';
  }
}

function memberNumberRefusal(onFile: string | null, expected?: string): IicrcSendRefused | null {
  if (!onFile) {
    return new IicrcSendRefused(
      'IICRC_MEMBER_NUMBER_REQUIRED',
      409,
      iicrcSubmissionFailureMessage('IICRC_MEMBER_NUMBER_REQUIRED')
    );
  }
  if (expected && expected !== onFile) {
    return new IicrcSendRefused(
      'IICRC_MEMBER_NUMBER_CHANGED',
      409,
      iicrcSubmissionFailureMessage('IICRC_MEMBER_NUMBER_CHANGED')
    );
  }
  return null;
}

export async function retryIicrcCecSubmission(
  submissionId: string,
  options?: Pick<ProcessIicrcCecSubmissionOptions, 'initiatedByAdminEmail'>
): Promise<ManualIicrcSendResult> {
  const row = await prisma.lmsIicrcCecSubmission.findUnique({
    where: { id: submissionId },
    select: { enrollmentId: true, initiatedByAdminEmail: true },
  });
  if (!row) throw new IicrcSendRefused('SUBMISSION_NOT_FOUND', 404, 'Submission not found');
  return describeResult(
    await processIicrcCecSubmissionForEnrollment(row.enrollmentId, {
      initiatedByAdminEmail: options?.initiatedByAdminEmail ?? row.initiatedByAdminEmail,
      forceSend: true,
    })
  );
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
    case 'dev_console':
      return 'Email is in test mode (EMAIL_DEV_CONSOLE), so nothing was sent.';
    case 'details_kept_changing':
      return 'The learner or course record kept changing while the email was being prepared. Try again.';
    case 'enrolment_not_completed':
      return 'This enrolment is no longer completed, so nothing was sent.';
    case 'staff_confirmed_not_sent':
      return 'Staff checked the earlier email and it was not sent. It can be sent again.';
    case 'send_failed':
      return 'Email delivery failed. Check server logs and network access to send.api.mailtrap.io.';
    case 'provider_error':
    case 'resend_error':
      return 'Mailtrap rejected the email. Verify MAILTRAP_API_KEY and your verified sending domain.';
    case 'course_not_cec_eligible':
      return 'This course is not eligible for IICRC CEC submission.';
    case 'auto_submit_disabled':
      return 'IICRC auto-submit is disabled and manual send did not complete.';
    case 'IICRC_MEMBER_NUMBER_REQUIRED':
      return 'Add an IICRC member number to this learner profile before sending CEC hours.';
    case 'IICRC_MEMBER_NUMBER_CHANGED':
      return 'The IICRC member number on this learner profile has changed. Refresh the page and check it before sending.';
    case 'IICRC_MEMBER_NUMBER_TOO_LONG':
      return 'The IICRC member number on this learner profile is too long to be right. Correct it, then send again.';
    case DETAILS_CHANGED:
    case 'too_late':
    case 'send_superseded':
    case 'send_check_failed':
      return 'The email was stopped before it left, so nothing was sent. Try again.';
    case 'missing_learner_name':
      return 'This learner has no full name on file. A certificate cannot be issued until they add their name (Profile → Full name); then retry.';
    case 'CLOUDINARY_NOT_CONFIGURED':
    case 'cloudinary_not_configured':
      return 'Certificate upload is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET on the server.';
    case 'delivery_unconfirmed':
      return 'An earlier email may already have reached the IICRC. Check it in the admin submissions list before sending again.';
    case 'submission_skipped':
      return 'IICRC submission was skipped. Ensure the course is complete and CEC-eligible.';
    case 'preparation_failed':
      return 'The certificate or email could not be prepared, so nothing was sent. Try again, and check the server logs if it keeps happening.';
    default:
      // An older record can hold a raw error here, which is not for this page.
      return 'IICRC renewal email could not be sent. The server logs have the reason.';
  }
}

/** How a send ended, with the reason in words when it did not go. */
async function describeResult(result: ProcessResult): Promise<ManualIicrcSendResult> {
  if (result.status === 'sent') return { ...result, failureReason: null };
  const failureReason =
    result.status === 'unconfirmed'
      ? 'delivery_unconfirmed'
      : ((await loadSubmissionFailureReason(result.submissionId)) ??
        (result.status === 'failed' ? 'send_failed' : 'submission_skipped'));
  return { ...result, failureReason, detail: iicrcSubmissionFailureMessage(failureReason) };
}

/**
 * Admin-triggered IICRC renewal email for a completed, CEC-eligible enrollment. It changes nothing
 * on the learner's profile: the number sent is the one on file, and a page showing an older number
 * is refused.
 */
export async function manualSendIicrcCecForEnrollment(params: {
  enrollmentId: string;
  studentId: string;
  iicrcMemberNumber?: string | null;
  initiatedByAdminEmail?: string | null;
}): Promise<ManualIicrcSendResult> {
  const enrollmentId = params.enrollmentId.trim();
  const studentId = params.studentId.trim();
  if (!enrollmentId || !studentId) {
    throw new IicrcSendRefused('INVALID_PARAMS', 400, 'An enrolment and a learner are required.');
  }

  const enrollment = await loadEnrollmentForSubmission(enrollmentId);
  if (!enrollment || enrollment.studentId !== studentId) {
    throw new IicrcSendRefused('ENROLLMENT_NOT_FOUND', 404, 'Enrolment not found for this learner.');
  }

  const existing = await submissionState({ enrollmentId });
  if (existing?.status === 'sent') {
    return { status: 'sent', submissionId: existing.id, alreadySent: true };
  }
  if (existing?.status === 'unconfirmed') {
    return describeResult({ status: 'unconfirmed', submissionId: existing.id });
  }

  // Checked here so a refusal leaves no record, and again each time the report is prepared.
  const onFile = enrollment.student.iicrcMemberNumber?.trim() || null;
  const expectedMemberNumber = params.iicrcMemberNumber?.trim() || onFile || undefined;
  const refusal = memberNumberRefusal(onFile, expectedMemberNumber);
  if (refusal) throw refusal;

  await ensureEnrollmentReadyForIicrcManual(enrollmentId);

  const ready = await loadEnrollmentForSubmission(enrollmentId);
  if (!ready || ready.status !== 'completed' || !ready.completedAt) {
    throw new IicrcSendRefused(
      'ENROLLMENT_NOT_COMPLETED',
      409,
      'This learner has not completed the course and its assessments.'
    );
  }
  if (claimForEnrollment(ready).earnedHours === null) {
    throw new IicrcSendRefused(
      'COURSE_NOT_CEC_ELIGIBLE',
      409,
      iicrcSubmissionFailureMessage('course_not_cec_eligible')
    );
  }

  return describeResult(
    await processIicrcCecSubmissionForEnrollment(enrollmentId, {
      initiatedByAdminEmail: params.initiatedByAdminEmail,
      forceSend: true,
      expectedMemberNumber,
    })
  );
}

export async function getCecSubmissionSummaryForEnrollment(enrollmentId: string): Promise<{
  status: IicrcCecSubmissionStatus | null;
  sent_at: string | null;
  recipient_email: string | null;
} | null> {
  if (!process.env.DATABASE_URL?.trim()) return null;
  const row = await prisma.lmsIicrcCecSubmission.findUnique({
    where: { enrollmentId },
    select: { sentAt: true, recipientEmail: true, ...SEND_EVIDENCE },
  });
  if (!row) return null;
  return {
    status: deliveryView(row).status as IicrcCecSubmissionStatus,
    sent_at: row.sentAt?.toISOString() ?? null,
    recipient_email: row.recipientEmail,
  };
}

export async function listIicrcCecSubmissionsForAdmin(options?: {
  limit?: number;
}): Promise<IicrcCecSubmissionRow[]> {
  const limit = Math.min(Math.max(options?.limit ?? 100, 1), 500);
  const include = {
    student: { select: { email: true, fullName: true } },
    course: { select: { title: true, slug: true } },
    enrollment: { select: { firstCompletedAt: true, completedAt: true } },
    communications: SEND_EVIDENCE.communications,
  } satisfies Prisma.LmsIicrcCecSubmissionInclude;
  const newest = await prisma.lmsIicrcCecSubmission.findMany({
    orderBy: { createdAt: 'desc' },
    take: limit,
    include,
  });
  // A report that has not gone, or still needs a decision, stays on the list however old it is.
  const older =
    newest.length < limit
      ? []
      : await prisma.lmsIicrcCecSubmission.findMany({
          where: { AND: [{ OR: [unsettled(), { status: { in: ['pending', 'failed'] } }] }, { id: { notIn: newest.map((r) => r.id) } }] },
          orderBy: { createdAt: 'desc' },
          include,
        });
  const rows = [...newest, ...older];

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
    ...deliveryView(r),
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
  }));
}

export async function getCecSubmissionsByEnrollmentIds(
  enrollmentIds: string[]
): Promise<Map<string, { status: string; sent_at: string | null }>> {
  const out = new Map<string, { status: string; sent_at: string | null }>();
  if (enrollmentIds.length === 0) return out;

  const rows = await prisma.lmsIicrcCecSubmission.findMany({
    where: { enrollmentId: { in: enrollmentIds } },
    select: { enrollmentId: true, sentAt: true, ...SEND_EVIDENCE },
  });
  for (const r of rows) {
    out.set(r.enrollmentId, {
      status: deliveryView(r).status,
      sent_at: r.sentAt?.toISOString() ?? null,
    });
  }
  return out;
}
