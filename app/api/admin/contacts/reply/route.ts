import { NextRequest, NextResponse } from 'next/server';

import { getAdminSessionOrNull } from '@/lib/admin/admin-session';
import {
  STANDARD_WORDING_REJECTION,
  ensureReplyDisclaimer,
  findStandardWordingInFreeText,
} from '@/lib/server/contact-reply';
import { ticketRefFromId } from '@/lib/server/contact-reply-dispatch';
import { getAppOrigin } from '@/lib/server/app-url';
import { sendContactReplyEmail } from '@/lib/server/transactional-email';
import { prisma } from '@/lib/prisma';

/**
 * POST — the founder's inline reply from the Contacts section. Sends the founder's
 * free-text reply immediately (with the disclaimer footer guaranteed), records the
 * send as an audit row, and marks the submission replied. Human-authored + human-sent,
 * so no draft-approval gate is needed.
 *
 * Body: { submissionId, replyBody }
 */
export async function POST(request: NextRequest) {
  const session = await getAdminSessionOrNull();
  if (!session) return NextResponse.json({ detail: 'Unauthorized' }, { status: 401 });

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({ detail: 'Database not configured' }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as { submissionId?: string; replyBody?: string };
  const submissionId = body.submissionId?.trim();
  const rawReply = body.replyBody?.trim();
  if (!submissionId || !rawReply) {
    return NextResponse.json({ detail: 'submissionId and replyBody required' }, { status: 400 });
  }

  // GP-706: free text from an authorised admin is still checked for standard wording.
  const wordingHit = findStandardWordingInFreeText(rawReply);
  if (wordingHit) {
    return NextResponse.json(
      { detail: STANDARD_WORDING_REJECTION, reason: wordingHit.reason },
      { status: 422 },
    );
  }

  const submission = await prisma.contactSubmission.findUnique({ where: { id: submissionId } });
  if (!submission) return NextResponse.json({ detail: 'Submission not found' }, { status: 404 });

  const replyBody = ensureReplyDisclaimer(rawReply);
  const ticketRef = ticketRefFromId(submissionId);

  const result = await sendContactReplyEmail({
    appOrigin: getAppOrigin(request),
    to: submission.email,
    replyBody,
    ticketRef,
  });
  if (!result.sent) {
    const detail = result.mayHaveBeenSent
      ? 'The mail provider did not confirm this reply, so it may already have been sent. Check the Mailtrap sending log before sending it again.'
      : `Send failed: ${result.reason}`;
    return NextResponse.json({ detail }, { status: result.mayHaveBeenSent ? 409 : 502 });
  }

  const now = new Date();
  try {
    await prisma.contactReplyDraft.create({
      data: {
        submissionId,
        recipientEmail: submission.email,
        recipientName: `${submission.firstName} ${submission.lastName}`.trim() || 'there',
        question: submission.message,
        replyBody,
        standardsCited: [],
        stormSources: [],
        ngramCheck: 'pass',
        autoSendEligible: false,
        draftedBy: `admin:${session.email}`,
        approvedBy: session.email,
        sentVia: 'human',
        status: 'sent',
        sentAt: now,
      },
    });
    await prisma.contactSubmission.update({ where: { id: submissionId }, data: { status: 'replied' } });
  } catch (error) {
    // Email already went out; log the audit-write failure but report success.
    console.error('[admin/contacts/reply] audit write failed after send:', error);
  }

  return NextResponse.json({ ok: true });
}
