import { sendEmail, type SendEmailParams } from '@/lib/server/email';

/**
 * Send a coaching email that must never undo the work it reports on. True only when the mail
 * service took it; a failure is logged by kind, with no address or content.
 */
export async function trySendEmail(kind: string, params: SendEmailParams): Promise<boolean> {
  try {
    const result = await sendEmail(params);
    if (!result.sent) console.error(`[coaching] ${kind} email not sent: ${result.reason}`);
    return result.sent;
  } catch (error) {
    console.error(
      `[coaching] ${kind} email failed:`,
      error instanceof Error ? error.message : 'unknown error'
    );
    return false;
  }
}
