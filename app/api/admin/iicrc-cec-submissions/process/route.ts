import { type NextRequest, NextResponse } from 'next/server';

import {
  IicrcSendRefused,
  type ManualIicrcSendResult,
  manualSendIicrcCecForEnrollment,
  retryIicrcCecSubmission,
} from '@/lib/server/iicrc-cec-submission';
import { captureServerError } from '@/lib/server/sentry';
import { isUuidParam } from '@/lib/server/uuid-param';

/** Making the certificate, uploading it and sending the email can exceed the default limit. */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = request.headers.get('authorization');
  return authHeader === `Bearer ${secret}`;
}

/** The one answer for every kind of send: `ok` only when the email went. */
function answer(result: ManualIicrcSendResult) {
  return NextResponse.json({
    ok: result.status === 'sent',
    status: result.status,
    submissionId: result.submissionId ?? null,
    alreadySent: result.alreadySent === true,
    failureReason: result.failureReason ?? null,
    detail: result.detail ?? null,
  });
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ detail: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ detail: 'Invalid JSON' }, { status: 400 });
  }

  const initiatedByAdminEmail = text(body.initiatedByAdminEmail) || null;
  const submissionId = text(body.submissionId);
  const enrollmentId = text(body.enrollmentId);
  const studentId = text(body.studentId);
  const isRetry = submissionId !== '';
  if (isRetry ? !isUuidParam(submissionId) : !isUuidParam(enrollmentId) || !isUuidParam(studentId)) {
    return NextResponse.json(
      { detail: 'A valid submissionId, or enrollmentId and studentId, is required' },
      { status: 400 }
    );
  }

  try {
    return answer(
      isRetry
        ? await retryIicrcCecSubmission(submissionId, { initiatedByAdminEmail })
        : await manualSendIicrcCecForEnrollment({
            enrollmentId,
            studentId,
            iicrcMemberNumber: text(body.iicrcMemberNumber),
            initiatedByAdminEmail,
          })
    );
  } catch (e) {
    if (e instanceof IicrcSendRefused) {
      return NextResponse.json({ detail: e.detail, code: e.message }, { status: e.httpStatus });
    }
    console.error('[iicrc-cec-submissions/process]', e);
    void captureServerError(e, { route: '/api/admin/iicrc-cec-submissions/process' });
    return NextResponse.json(
      { detail: 'The send could not be completed. Refresh the page and check its status.' },
      { status: 500 }
    );
  }
}
