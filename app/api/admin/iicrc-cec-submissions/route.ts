import { type NextRequest, NextResponse } from 'next/server';

import { getAdminSessionOrNull } from '@/lib/admin/admin-session';
import { answerDelivery } from '@/lib/server/iicrc-cec-attempt';
import {
  IicrcSendRefused,
  listIicrcCecSubmissionsForAdmin,
  type ManualIicrcSendResult,
  manualSendIicrcCecForEnrollment,
  retryIicrcCecSubmission,
} from '@/lib/server/iicrc-cec-submission';
import { listRenewalSubmissionsForStudent } from '@/lib/server/iicrc-renewal-communication';
import { captureServerError } from '@/lib/server/sentry';
import { isUuidParam } from '@/lib/server/uuid-param';

/** Making the certificate, uploading it and sending the email can exceed the default limit. */
export const maxDuration = 60;
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Most sends finish well inside this. A slower one carries on, and the page says so. */
const WAIT_FOR_RESULT_MS = 10_000;

const isAnswer = (value: string): value is 'sent' | 'not_sent' =>
  value === 'sent' || value === 'not_sent';

const refuse = (detail: string, status = 400) => NextResponse.json({ detail }, { status });

/** The one answer for every kind of send: `ok` only when the email went. */
const answer = (result: ManualIicrcSendResult) =>
  NextResponse.json({
    ok: result.status === 'sent',
    status: result.status,
    submissionId: result.submissionId ?? null,
    alreadySent: result.alreadySent === true,
    failureReason: result.failureReason ?? null,
    detail: result.detail ?? null,
  });

function failed(e: unknown) {
  if (e instanceof IicrcSendRefused) {
    return NextResponse.json({ detail: e.detail, code: e.message }, { status: e.httpStatus });
  }
  console.error('[admin/iicrc-cec-submissions]', e);
  void captureServerError(e, { route: '/api/admin/iicrc-cec-submissions' });
  return refuse('That could not be completed. Refresh the page and check its status.', 500);
}

/**
 * The send runs here, not in a second request that might never arrive, so "still running" is
 * always true when it is said. It carries on after the reply.
 */
async function runSend(send: () => Promise<ManualIicrcSendResult>) {
  const finished = send().then(answer).catch(failed);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const stillRunning = new Promise<NextResponse>((resolve) => {
    timer = setTimeout(
      () =>
        resolve(
          NextResponse.json(
            {
              ok: true,
              status: 'processing',
              detail:
                'IICRC renewal email is still being prepared or sent. Refresh this page in a moment to see how it ended.',
            },
            { status: 202 }
          )
        ),
      WAIT_FOR_RESULT_MS
    );
  });
  return Promise.race([finished, stillRunning]).finally(() => clearTimeout(timer));
}

export async function GET(request: NextRequest) {
  const session = await getAdminSessionOrNull();
  if (!session) {
    return NextResponse.json({ detail: 'Unauthorized' }, { status: 401 });
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({ detail: 'Database not configured' }, { status: 503 });
  }

  const studentId = request.nextUrl.searchParams.get('studentId')?.trim() ?? '';
  if (studentId) {
    const submissions = await listRenewalSubmissionsForStudent(studentId);
    return NextResponse.json({ submissions });
  }

  const submissions = await listIicrcCecSubmissionsForAdmin({ limit: 200 });
  return NextResponse.json({ submissions });
}

/**
 * One request does one thing:
 *  - enrollmentId + studentId + iicrcMemberNumber: send this learner's report
 *  - submissionId: try a report again that did not go
 *  - answerFor + delivery + attempt: what staff found when they checked an unclear email.
 *    `not_sent` also sends it again.
 */
export async function POST(request: NextRequest) {
  const session = await getAdminSessionOrNull();
  if (!session) {
    return NextResponse.json({ detail: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return refuse('Invalid JSON');

  // A page opened before this release may still send the older name.
  body.iicrcMemberNumber ??= body.iicrc_member_number;
  const fields = [
    'submissionId',
    'answerFor',
    'delivery',
    'attempt',
    'enrollmentId',
    'studentId',
  ] as const;
  for (const name of [...fields, 'iicrcMemberNumber'] as const) {
    if (body[name] !== undefined && typeof body[name] !== 'string') {
      return refuse(`${name} must be text`);
    }
  }
  const read = (name: string) => ((body[name] as string | undefined) ?? '').trim();
  const [submissionId, answerFor, delivery, attempt, enrollmentId, studentId] = fields.map(read);
  const iicrcMemberNumber = read('iicrcMemberNumber');
  const initiatedByAdminEmail = session.email;
  // Present but empty is still an answer, and a wrong one: it must not become a plain retry.
  const answers = ['answerFor', 'delivery', 'attempt'].some((name) => body[name] !== undefined);

  if (enrollmentId || studentId || iicrcMemberNumber) {
    if (submissionId || answers) {
      return refuse('Send a report, or answer for an earlier one, not both in one request.');
    }
    if (!isUuidParam(enrollmentId) || !isUuidParam(studentId) || !iicrcMemberNumber) {
      return refuse('A valid enrollmentId, studentId and iicrcMemberNumber are required');
    }
    return runSend(() =>
      manualSendIicrcCecForEnrollment({
        enrollmentId,
        studentId,
        iicrcMemberNumber,
        initiatedByAdminEmail,
      })
    );
  }

  if (answers) {
    if (submissionId || !isUuidParam(answerFor) || !attempt || !isAnswer(delivery)) {
      return refuse(
        'An answer needs answerFor (the submission), delivery ("sent" or "not_sent") and the attempt it is about.'
      );
    }
    let result: Awaited<ReturnType<typeof answerDelivery>>;
    try {
      result = await answerDelivery({
        submissionId: answerFor,
        attempt,
        answer: delivery,
        adminEmail: session.email,
      });
    } catch (e) {
      return failed(e);
    }
    if (result === 'not_found') return refuse('Submission not found', 404);
    if (result === 'conflict') {
      return refuse(
        'This email has changed since the page was opened, so your answer was not used. The list now shows how it stands.',
        409
      );
    }
    if (delivery === 'sent') return NextResponse.json({ ok: true, status: 'sent' });
  } else if (!isUuidParam(submissionId)) {
    return refuse(
      'A valid submissionId, or enrollmentId, studentId and iicrcMemberNumber, is required'
    );
  }

  return runSend(() => retryIicrcCecSubmission(answerFor || submissionId, { initiatedByAdminEmail }));
}
