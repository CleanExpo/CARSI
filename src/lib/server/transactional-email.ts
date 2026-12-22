/**
 * Single entry point for all CARSI transactional emails.
 * Uses branded templates from email-templates.ts and delivery from email.ts.
 */

import { buildGuestPasswordSetupPath } from '@/lib/auth/guest-recovery-path';
import { signEmailUnsubscribeToken } from '@/lib/auth/session-jwt';
import { ccwRoadshowEvents } from '@/lib/marketing/ccw-roadshow';
import { selectPrepurchaseVoucher } from '@/lib/marketing/ccw-roadshow-offers';
import { prisma } from '@/lib/prisma';
import { getAppOrigin } from '@/lib/server/app-url';
import { isCcwAttendeeOffersEnabled } from '@/lib/server/ccw-offers-flag';
import {
  buildRegistrationEmail,
  type RoadshowEmailKind,
} from '@/lib/server/ccw-roadshow-registration-email';
import { isEmailConfigured, sendEmail, type SendEmailResult } from '@/lib/server/email';
import { buildUnsubscribeUrl } from '@/lib/server/email-preferences';
import {
  renderAdminPasswordResetEmail,
  renderCcwRoadshowBookingConfirmationEmail,
  renderCcwRoadshowOfferPackEmail,
  renderContactNotificationEmail,
  renderContactReplyEmail,
  renderEnrollmentWelcomeEmail,
  renderGovContractorGuideEmail,
  renderLearnerLifecycleEmail,
  renderPasswordResetEmail,
  renderRecertReminderEmail,
  renderRegistrationWelcomeEmail,
  renderTeamMemberAddedEmail,
  renderToolboxTalkEmail,
  renderOwnerCircleBookingConfirmationEmail,
  renderYearlyMembershipEmail,
} from '@/lib/server/email-templates';
import type { BusinessCoachingSession } from '@/lib/marketing/business-coaching';
import { businessCoachingPath } from '@/lib/marketing/business-coaching';
import { getFirstLessonLearnPath } from '@/lib/server/first-lesson';
import { isProvisionalPasswordHash } from '@/lib/server/lms-auth';
import {
  tryBuildTaxInvoice,
  type TaxInvoiceCheckout,
} from '@/lib/billing/tax-invoice';

export { isEmailConfigured };
export type { SendEmailResult };

export async function sendPasswordResetEmail(params: {
  to: string;
  resetLink: string;
  fullName?: string | null;
  appOrigin: string;
}): Promise<SendEmailResult> {
  const name = params.fullName?.trim() || params.to.split('@')[0];
  const { html, text } = renderPasswordResetEmail({
    appOrigin: params.appOrigin,
    name,
    resetLink: params.resetLink,
  });

  return sendEmail({
    to: params.to,
    subject: 'Reset your CARSI password',
    html,
    text,
  });
}

export async function sendRegistrationWelcomeEmail(params: {
  to: string;
  fullName: string;
  dashboardUrl: string;
  appOrigin: string;
  confirmUrl?: string;
}): Promise<SendEmailResult> {
  const name = params.fullName.trim() || params.to.split('@')[0];
  const { html, text } = renderRegistrationWelcomeEmail({
    appOrigin: params.appOrigin,
    name,
    dashboardUrl: params.dashboardUrl,
    confirmUrl: params.confirmUrl,
  });

  return sendEmail({
    to: params.to,
    subject: 'Welcome to CARSI Learning',
    html,
    text,
  });
}

export async function sendRecertReminderEmail(params: {
  to: string;
  name: string;
  expiryDate: string;
  milestone: 't_minus_30' | 't_minus_7' | 'overdue';
  appOrigin: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  // See RECERT_LINK in recert-reminders.ts: `/dashboard/credentials` has no index page and no
  // redirect, so this link 404'd. The credentials wallet lives under /dashboard/student/.
  const renewalsUrl = `${base}/dashboard/student/credentials`;
  const { html, text } = renderRecertReminderEmail({
    appOrigin: params.appOrigin,
    name: params.name,
    expiryDate: params.expiryDate,
    milestone: params.milestone,
    renewalsUrl,
  });
  const subject =
    params.milestone === 'overdue'
      ? 'Your IICRC certification has expired'
      : `IICRC certification renewal due (expires ${params.expiryDate})`;
  return sendEmail({ to: params.to, subject, html, text });
}

export async function sendLearnerLifecycleEmail(params: {
  to: string;
  name: string;
  courseTitle: string;
  milestone: 'not_started_d2' | 'stalled_d7' | 'course_complete';
  actionUrl: string;
  credentialsUrl: string;
  appOrigin: string;
}): Promise<SendEmailResult> {
  const { html, text } = renderLearnerLifecycleEmail({
    appOrigin: params.appOrigin,
    name: params.name,
    courseTitle: params.courseTitle,
    milestone: params.milestone,
    actionUrl: params.actionUrl,
    credentialsUrl: params.credentialsUrl,
  });
  const subject =
    params.milestone === 'course_complete'
      ? `Course complete — ${params.courseTitle}`
      : params.milestone === 'stalled_d7'
        ? `Continue your course — ${params.courseTitle}`
        : `Your course is ready — ${params.courseTitle}`;
  return sendEmail({ to: params.to, subject, html, text });
}

export async function sendToolboxTalkEmail(params: {
  to: string;
  /** Recipient's LMS user id — used to mint the one-click unsubscribe token. */
  userId: string;
  name: string;
  talkTitle: string;
  monthLabel: string;
  courseUrl: string;
}): Promise<SendEmailResult> {
  const appOrigin = getAppOrigin();
  const unsubscribeUrl = buildUnsubscribeUrl(
    appOrigin,
    await signEmailUnsubscribeToken(params.userId)
  );
  const { html, text } = renderToolboxTalkEmail({
    appOrigin,
    name: params.name,
    talkTitle: params.talkTitle,
    monthLabel: params.monthLabel,
    courseUrl: params.courseUrl,
    unsubscribeUrl,
  });
  return sendEmail({
    to: params.to,
    subject: `${params.monthLabel} Toolbox Talk: ${params.talkTitle}`,
    html,
    text,
    headers: {
      // RFC 8058 one-click unsubscribe (Gmail/Yahoo bulk-sender requirement).
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}

export async function sendEnrollmentWelcomeEmail(params: {
  studentId: string;
  courseSlug: string;
  appOrigin: string;
  offers?: import('@/lib/marketing/ccw-roadshow-offers').CcwAttendeeOffer[];
  /**
   * Pass only from a purchase, with the Stripe Checkout session itself as
   * `checkout`. The tax-invoice owner issues an invoice only when that session is
   * paid, for its `amount_total` (GP-761).
   * Free, membership, team and attendance enrolments leave it out. The Buyer on the
   * invoice is the payer as that session recorded them, never the learner's account.
   */
  payment?: {
    checkout: TaxInvoiceCheckout;
    seatCount?: number;
  };
}): Promise<SendEmailResult> {
  const { studentId, courseSlug, appOrigin } = params;
  const user = await prisma.lmsUser.findUnique({
    where: { id: studentId },
    select: { email: true, fullName: true, hashedPassword: true },
  });
  const course = await prisma.lmsCourse.findUnique({
    where: { slug: courseSlug.trim().toLowerCase() },
    select: { title: true },
  });
  if (!user?.email || !course) {
    return { sent: false, reason: 'send_failed' };
  }

  const base = resolveAppOrigin(appOrigin);
  const learnPath = (await getFirstLessonLearnPath(courseSlug)) ?? '/dashboard/student';
  const startUrl = `${base}${learnPath}`;
  const dashboardUrl = `${base}/dashboard/student`;
  const name = user.fullName?.trim() || user.email.split('@')[0];
  // A Stripe-only guest never set a password, so every link in this email leads
  // to a login they cannot perform. Send them to set one first. This points at
  // the existing /forgot-password PAGE, not a minted token — deliberately, so
  // the enrolment path gains no new authenticating surface (cf. P0-A).
  const needsPasswordSetup = isProvisionalPasswordHash(user.hashedPassword ?? '');
  const setPasswordUrl = `${base}${buildGuestPasswordSetupPath({
    email: user.email,
    next: learnPath,
  })}`;

  const { html, text } = renderEnrollmentWelcomeEmail({
    appOrigin: base,
    name,
    courseTitle: course.title,
    startUrl,
    dashboardUrl,
    needsPasswordSetup,
    setPasswordUrl,
    offers: params.offers,
    taxInvoice: params.payment
      ? tryBuildTaxInvoice({
          item:
            params.payment.seatCount && params.payment.seatCount > 1
              ? `${course.title}, team purchase (${params.payment.seatCount} seats)`
              : course.title,
          checkout: params.payment.checkout,
          issuedAt: new Date(),
        })
      : null,
  });

  return sendEmail({
    to: user.email,
    subject: `You're enrolled — ${course.title}`,
    html,
    text,
  });
}

/** One email for a whole paid class pack, with its tax invoice, instead of one per class. */
export async function sendCecPackWelcomeEmail(params: {
  studentId: string;
  packName: string;
  firstCourseSlug: string;
  appOrigin: string;
  checkout: TaxInvoiceCheckout;
}): Promise<SendEmailResult> {
  const user = await prisma.lmsUser.findUnique({
    where: { id: params.studentId },
    select: { email: true, fullName: true, hashedPassword: true },
  });
  if (!user?.email) return { sent: false, reason: 'send_failed' };
  const base = resolveAppOrigin(params.appOrigin);
  const learnPath = (await getFirstLessonLearnPath(params.firstCourseSlug)) ?? '/dashboard/student';
  const { html, text } = renderEnrollmentWelcomeEmail({
    appOrigin: base,
    name: user.fullName?.trim() || user.email.split('@')[0],
    courseTitle: params.packName,
    startUrl: `${base}${learnPath}`,
    dashboardUrl: `${base}/dashboard/student`,
    needsPasswordSetup: isProvisionalPasswordHash(user.hashedPassword ?? ''),
    setPasswordUrl: `${base}${buildGuestPasswordSetupPath({ email: user.email, next: learnPath })}`,
    taxInvoice: tryBuildTaxInvoice({
      item: params.packName,
      checkout: params.checkout,
      issuedAt: new Date(),
    }),
  });
  return sendEmail({ to: user.email, subject: `You're enrolled — ${params.packName}`, html, text });
}

export async function sendTeamMemberAddedEmail(params: {
  to: string;
  memberName: string;
  inviterName: string;
  teamName: string;
  courseTitles: string[];
  appOrigin: string;
  temporaryPassword?: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const loginUrl = `${base}/login`;
  const name = params.memberName.trim() || params.to.split('@')[0];
  const subjectCourse =
    params.courseTitles.length === 1
      ? params.courseTitles[0]!
      : params.courseTitles.length > 1
        ? `${params.courseTitles.length} CARSI courses`
        : 'your CARSI courses';

  const { html, text } = renderTeamMemberAddedEmail({
    appOrigin: base,
    memberName: name,
    inviterName: params.inviterName,
    teamName: params.teamName,
    courseTitles: params.courseTitles,
    loginUrl,
    memberEmail: params.to,
    temporaryPassword: params.temporaryPassword,
  });

  return sendEmail({
    to: params.to,
    subject: `${params.inviterName} gave you access to ${subjectCourse}`,
    html,
    text,
  });
}

export async function sendYearlyMembershipEmail(params: {
  to: string;
  memberName: string;
  memberEmail: string;
  temporaryPassword: string;
  priceLabel: string;
  courseCount: number;
  /** Published courses on offer; when above `courseCount` the copy drops the full-library claim. */
  publishedCourseCount?: number;
  durationLabel: string;
  appOrigin: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const loginUrl = `${base}/login`;
  const dashboardUrl = `${base}/dashboard/student`;
  const name = params.memberName.trim() || params.to.split('@')[0];

  const { html, text } = renderYearlyMembershipEmail({
    appOrigin: base,
    memberName: name,
    memberEmail: params.memberEmail,
    temporaryPassword: params.temporaryPassword,
    priceLabel: params.priceLabel,
    courseCount: params.courseCount,
    publishedCourseCount: params.publishedCourseCount,
    durationLabel: params.durationLabel,
    loginUrl,
    dashboardUrl,
  });

  return sendEmail({
    to: params.to,
    subject: 'Your CARSI Yearly Membership — sign-in details',
    html,
    text,
  });
}

export async function sendAdminPasswordResetEmail(params: {
  to: string;
  memberName: string | null;
  memberEmail: string;
  temporaryPassword: string;
  appOrigin: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const loginUrl = `${base}/login`;
  const name = params.memberName?.trim() || params.to.split('@')[0] || 'Learner';

  const { html, text } = renderAdminPasswordResetEmail({
    appOrigin: base,
    memberName: name,
    memberEmail: params.memberEmail,
    temporaryPassword: params.temporaryPassword,
    loginUrl,
  });

  return sendEmail({
    to: params.to,
    subject: 'Your CARSI Learning password was reset',
    html,
    text,
  });
}

export async function sendCcwRoadshowBookingConfirmationEmail(params: {
  to: string;
  attendeeName: string;
  eventCity: string;
  eventDates: string;
  dateRangeLabel: string;
  timeLabel: string;
  venueName: string;
  venueAddress: string;
  ticketLabel: string;
  seatCount: number;
  amountLabel: string;
  /** The Stripe Checkout session; the email is a tax invoice only when it is paid (GP-761). */
  checkout: TaxInvoiceCheckout;
  businessName?: string;
  phone?: string;
  appOrigin: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const eventPageUrl = `${base}/events/ccw-roadshow`;

  const { html, text } = renderCcwRoadshowBookingConfirmationEmail({
    appOrigin: base,
    attendeeName: params.attendeeName,
    eventCity: params.eventCity,
    eventDates: params.eventDates,
    dateRangeLabel: params.dateRangeLabel,
    timeLabel: params.timeLabel,
    venueName: params.venueName,
    venueAddress: params.venueAddress,
    ticketLabel: params.ticketLabel,
    seatCount: params.seatCount,
    amountLabel: params.amountLabel,
    businessName: params.businessName,
    phone: params.phone,
    eventPageUrl,
    taxInvoice: tryBuildTaxInvoice({
      item: `CARSI Roadshow ${params.eventCity}, ${params.ticketLabel} (${params.seatCount} ${params.seatCount === 1 ? 'seat' : 'seats'})`,
      checkout: params.checkout,
      issuedAt: new Date(),
    }),
  });

  try {
    const result = await sendEmail({
      to: params.to,
      subject: `Booking confirmed — CARSI Roadshow ${params.eventCity}`,
      html,
      text,
    });

    if (!result.sent) {
      console.error('[ccw-roadshow-email] confirmation email not sent', {
        to: params.to,
        eventCity: params.eventCity,
        reason: result.reason,
        messageId: result.messageId,
      });
    }

    return result;
  } catch (error) {
    console.error('[ccw-roadshow-email] confirmation email error', {
      to: params.to,
      eventCity: params.eventCity,
      error:
        error instanceof Error
          ? { message: error.message, name: error.name, stack: error.stack }
          : error,
    });
    throw error;
  }
}

/**
 * Free roadshow registration email (confirmed / waitlisted / promoted).
 * Carries the free-entry token; the template never tells a waitlisted attendee
 * to show a token at check-in.
 */
export async function sendCcwRoadshowRegistrationEmail(params: {
  to: string;
  kind: RoadshowEmailKind;
  attendeeName: string;
  eventCity: string;
  dateRangeLabel: string;
  timeLabel: string;
  venueName: string;
  venueAddress: string;
  seatCount: number;
  freeEntryToken: string;
  appOrigin: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');

  // Pre-purchase store-credit voucher CTA — only for seat holders (confirmed /
  // promoted), only when the offers flag is on and the purchase window is open.
  // Waitlisted attendees have no seat to lock in, so they don't get the CTA.
  let voucherUrl: string | undefined;
  if (params.kind === 'confirmed' || params.kind === 'promoted') {
    const event = ccwRoadshowEvents.find((e) => e.city === params.eventCity);
    if (event) {
      const voucher = selectPrepurchaseVoucher(event, new Date(), {
        enabled: isCcwAttendeeOffersEnabled(),
      });
      voucherUrl = voucher?.url;
    }
  }

  const { subject, html, text } = buildRegistrationEmail({
    kind: params.kind,
    attendeeName: params.attendeeName,
    eventCity: params.eventCity,
    dateRangeLabel: params.dateRangeLabel,
    timeLabel: params.timeLabel,
    venueName: params.venueName,
    venueAddress: params.venueAddress,
    seatCount: params.seatCount,
    freeEntryToken: params.freeEntryToken,
    eventPageUrl: `${base}/events/ccw-roadshow`,
    voucherUrl,
  });

  return sendEmail({ to: params.to, subject, html, text });
}

/**
 * Internal notification to the campaign owner(s) when someone registers for a
 * roadshow city event (Melbourne → Phill; Sydney → Toby + Phill). Recipients are
 * resolved server-side via getRoadshowNotifyRecipients. No-op caller-side when the
 * recipient list is empty. Rides the same Mailtrap transport as attendee email.
 */
export async function sendCcwRoadshowOrganizerNotificationEmail(params: {
  to: string[];
  eventCity: string;
  dateRangeLabel: string;
  registrationStatus: string;
  seatCount: number;
  freeEntryToken: string;
  companyName?: string;
  contactEmail: string;
  contactPhone?: string;
  attendees: { fullName: string; yearsExperience: string; goals: string }[];
  appOrigin: string;
}): Promise<SendEmailResult> {
  if (params.to.length === 0) {
    return { sent: false, reason: 'not_configured' };
  }

  const base = params.appOrigin.replace(/\/$/, '');
  const adminUrl = `${base}/admin/ccw-roadshow`;
  const statusLabel = params.registrationStatus === 'confirmed' ? 'Confirmed' : 'Waitlisted';
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const attendeeLinesText = params.attendees
    .map((a, i) => `  ${i + 1}. ${a.fullName} (${a.yearsExperience} yrs) — ${a.goals}`)
    .join('\n');
  const attendeeLinesHtml = params.attendees
    .map(
      (a) =>
        `<li><strong>${esc(a.fullName)}</strong> (${esc(a.yearsExperience)} yrs) — ${esc(a.goals)}</li>`
    )
    .join('');

  const text = [
    `New CARSI Roadshow ${params.eventCity} registration — ${statusLabel}`,
    '',
    `Event: ${params.eventCity} (${params.dateRangeLabel})`,
    `Status: ${statusLabel}`,
    `Seats: ${params.seatCount}`,
    `Free-entry token: ${params.freeEntryToken}`,
    `Business: ${params.companyName || '—'}`,
    `Contact: ${params.contactEmail}${params.contactPhone ? ` / ${params.contactPhone}` : ''}`,
    '',
    'Attendees:',
    attendeeLinesText || '  (none)',
    '',
    `Manage: ${adminUrl}`,
  ].join('\n');

  const html = `
    <div style="font-family:system-ui,Segoe UI,Arial,sans-serif;font-size:14px;color:#0f172a;">
      <h2 style="margin:0 0 12px;">New CARSI Roadshow ${esc(params.eventCity)} registration — ${statusLabel}</h2>
      <p style="margin:0 0 4px;"><strong>Event:</strong> ${esc(params.eventCity)} (${esc(params.dateRangeLabel)})</p>
      <p style="margin:0 0 4px;"><strong>Status:</strong> ${statusLabel}</p>
      <p style="margin:0 0 4px;"><strong>Seats:</strong> ${params.seatCount}</p>
      <p style="margin:0 0 4px;"><strong>Free-entry token:</strong> ${esc(params.freeEntryToken)}</p>
      <p style="margin:0 0 4px;"><strong>Business:</strong> ${esc(params.companyName || '—')}</p>
      <p style="margin:0 0 12px;"><strong>Contact:</strong> ${esc(params.contactEmail)}${params.contactPhone ? ` / ${esc(params.contactPhone)}` : ''}</p>
      <p style="margin:0 0 4px;"><strong>Attendees:</strong></p>
      <ul style="margin:0 0 12px;padding-left:18px;">${attendeeLinesHtml || '<li>(none)</li>'}</ul>
      <p style="margin:0;"><a href="${adminUrl}">Manage roadshow registrations</a></p>
    </div>`;

  return sendEmail({
    to: params.to,
    replyTo: params.contactEmail,
    subject: `[CCW ${params.eventCity}] ${statusLabel} registration — ${params.companyName || params.contactEmail}`,
    html,
    text,
  });
}

export async function sendContactNotificationEmail(params: {
  appOrigin: string;
  ticketRef: string;
  firstName: string;
  lastName: string;
  email: string;
  message: string;
  notifyTo: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const { html, text } = renderContactNotificationEmail({
    appOrigin: base,
    ticketRef: params.ticketRef,
    firstName: params.firstName,
    lastName: params.lastName,
    email: params.email,
    message: params.message,
    adminContactsUrl: `${base}/admin/contacts`,
  });

  return sendEmail({
    to: params.notifyTo,
    replyTo: params.email,
    subject: `[CARSI Contact #${params.ticketRef}] ${params.firstName} ${params.lastName}`,
    html,
    text,
  });
}

/**
 * GP-199: deliver the government-contractor lead-magnet guide to the lead who
 * requested it. `downloadUrl` should be absolute so it works from any inbox.
 */
export async function sendGovContractorGuideEmail(params: {
  to: string;
  appOrigin: string;
  downloadUrl: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const { html, text } = renderGovContractorGuideEmail({
    appOrigin: base,
    downloadUrl: params.downloadUrl,
  });

  return sendEmail({
    to: params.to,
    subject: 'Your guide: How to Get on Government Restoration Panels',
    html,
    text,
  });
}

export async function sendHubSubmissionNotificationEmail(params: {
  notifyTo: string;
  submissionType: string;
  reference: string;
  submitterName: string;
  submitterEmail: string;
  submissionTitle: string;
  submissionUrl?: string | null;
  submissionDescription?: string | null;
  leadSource?: string | null;
}): Promise<SendEmailResult> {
  const lines = [
    `New ${params.submissionType} hub submission (#${params.reference})`,
    '',
    `Name: ${params.submitterName}`,
    `Email: ${params.submitterEmail}`,
    `Title: ${params.submissionTitle}`,
    params.submissionUrl ? `URL: ${params.submissionUrl}` : null,
    params.leadSource ? `Lead source: ${params.leadSource}` : null,
    '',
    params.submissionDescription?.trim() || '(No description provided)',
  ].filter((line): line is string => line !== null);

  const text = lines.join('\n');
  const html = `<pre style="font-family:ui-monospace,monospace;font-size:13px;line-height:1.5">${text.replace(/</g, '&lt;')}</pre>`;

  return sendEmail({
    to: params.notifyTo,
    replyTo: params.submitterEmail,
    subject: `[CARSI Hub #${params.reference}] ${params.submissionType} — ${params.submissionTitle}`,
    html,
    text,
  });
}

/**
 * Send an IICRC-grounded reply to a contact enquiry (Phase 2). Used by both the
 * founder's inline reply from the Contacts section and the 2h SLA auto-dispatch.
 * `replyBody` is the exact composed, cited, disclaimered text — never mutated here.
 */
export async function sendContactReplyEmail(params: {
  appOrigin: string;
  to: string;
  replyBody: string;
  ticketRef?: string;
  replyTo?: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const ref = params.ticketRef?.trim();
  const { html, text } = renderContactReplyEmail({
    appOrigin: base,
    replyBody: params.replyBody,
    ticketRef: ref,
  });

  return sendEmail({
    to: params.to,
    replyTo:
      params.replyTo?.trim() ||
      process.env.CONTACT_NOTIFY_EMAIL?.trim() ||
      process.env.ADMIN_EMAIL?.trim() ||
      'support@carsi.com.au',
    subject: ref ? `Re: your enquiry to CARSI [#${ref}]` : 'Re: your enquiry to CARSI',
    html,
    text,
  });
}

export async function sendBusinessCoachingConfirmationEmail(params: {
  to: string;
  attendeeName: string;
  session: BusinessCoachingSession;
  packageLabel: string;
  seatCount: number;
  amountLabel: string;
  /** The Stripe Checkout session; the email is a tax invoice only when it is paid (GP-761). */
  checkout: TaxInvoiceCheckout;
  registrationStatus: 'confirmed' | 'waitlisted';
  businessName?: string;
  phone?: string;
  discussionTopic?: string;
  appOrigin: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const { html, text } = renderOwnerCircleBookingConfirmationEmail({
    appOrigin: base,
    name: params.attendeeName,
    sessionTitle: params.session.title,
    dateLabel: params.session.dateLabel,
    timeLabel: params.session.timeLabel,
    venueName: params.session.venueName,
    venueAddress: params.session.venueAddress,
    packageLabel: params.packageLabel,
    seatCount: params.seatCount,
    amountLabel: params.amountLabel,
    registrationStatus: params.registrationStatus,
    businessName: params.businessName,
    discussionTopic: params.discussionTopic,
    programUrl: `${base}${businessCoachingPath}`,
    taxInvoice: tryBuildTaxInvoice({
      item: `Owner Circle: ${params.session.title}, ${params.packageLabel} (${params.seatCount} ${params.seatCount === 1 ? 'seat' : 'seats'})`,
      checkout: params.checkout,
      issuedAt: new Date(),
    }),
  });

  return sendEmail({
    to: params.to,
    subject: `Owner Circle booking — ${params.session.monthLabel}`,
    html,
    text,
  });
}

export async function sendCcwRoadshowOfferPackEmail(params: {
  to: string;
  attendeeName: string;
  eventCity: string;
  eventDates: string;
  /** `null` ⇒ the pack sends without the Shopify CTA. Never a preview link. */
  shopifyTrainingUrl: string | null;
  socialLinks: ReadonlyArray<{ label: string; href: string }>;
  appOrigin: string;
}): Promise<SendEmailResult> {
  const base = params.appOrigin.replace(/\/$/, '');
  const { html, text } = renderCcwRoadshowOfferPackEmail({
    appOrigin: base,
    attendeeName: params.attendeeName,
    eventCity: params.eventCity,
    eventDates: params.eventDates,
    shopifyTrainingUrl: params.shopifyTrainingUrl,
    socialLinks: params.socialLinks,
  });

  return sendEmail({
    to: params.to,
    subject: `Thanks for ${params.eventCity} — your CARSI roadshow offers`,
    html,
    text,
  });
}

/** Resolve app origin when only a request or explicit origin string is available. */
export function resolveAppOrigin(
  originOrRequest?: { nextUrl?: { origin: string } } | string | null
): string {
  if (typeof originOrRequest === 'string' && originOrRequest.trim()) {
    return getAppOrigin({ nextUrl: { origin: originOrRequest } });
  }
  if (originOrRequest && typeof originOrRequest === 'object' && 'nextUrl' in originOrRequest) {
    return getAppOrigin(originOrRequest);
  }
  return getAppOrigin();
}
