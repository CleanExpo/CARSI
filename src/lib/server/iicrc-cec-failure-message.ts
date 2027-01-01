import { DETAILS_CHANGED } from '@/lib/server/iicrc-cec-delivery-state';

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
      // An older record can hold a raw error, and its email may still have gone.
      return 'Something went wrong with the IICRC renewal email. The server logs have the reason.';
  }
}

/** What a page shows. Older records can hold a raw error, which is never shown. */
export const shownFailure = (reason: string | null): string | null =>
  reason && iicrcSubmissionFailureMessage(reason);
