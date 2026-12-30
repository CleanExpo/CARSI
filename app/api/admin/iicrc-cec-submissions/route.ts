import { type NextRequest, NextResponse } from 'next/server';

import { getAdminSessionOrNull } from '@/lib/admin/admin-session';
import { getAppOrigin } from '@/lib/server/app-url';
import { answerDelivery } from '@/lib/server/iicrc-cec-attempt';
import { listIicrcCecSubmissionsForAdmin } from '@/lib/server/iicrc-cec-submission';
import { listRenewalSubmissionsForStudent } from '@/lib/server/iicrc-renewal-communication';
import { isUuidParam } from '@/lib/server/uuid-param';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Most sends finish well inside this. A slower one carries on, and the page says so. */
const WAIT_FOR_RESULT_MS = 10_000;

const refuse = (detail: string, status = 400) => NextResponse.json({ detail }, { status });

/**
 * Run the send in its own request, because it can outlast this one, and pass on what it says. Only
 * a send that is still running after the wait is reported as in progress.
 */
async function runSend(request: NextRequest, payload: Record<string, unknown>) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return refuse(
      'Background processing is not configured (CRON_SECRET). Set it on the server so IICRC sends can complete without timing out.',
      503
    );
  }

  const finished = fetch(`${getAppOrigin(request)}/api/admin/iicrc-cec-submissions/process`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secret}`,
    },
    body: JSON.stringify(payload),
  })
    .then(async (res) => NextResponse.json(await res.json(), { status: res.status }))
    .catch((e) => {
      console.error('[admin/iicrc-cec-submissions] send request failed', e);
      return refuse(
        'The send could not be confirmed. Refresh the page and check its status before trying again.',
        502
      );
    });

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
 *  - submissionId + delivery + attempt: what staff found when they checked an unclear email.
 *    `not_sent` also sends it again.
 */
export async function POST(request: NextRequest) {
  const session = await getAdminSessionOrNull();
  if (!session) {
    return NextResponse.json({ detail: 'Unauthorized' }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') return refuse('Invalid JSON');

  const fields = ['submissionId', 'delivery', 'attempt', 'enrollmentId', 'studentId'] as const;
  for (const name of [...fields, 'iicrcMemberNumber'] as const) {
    if (body[name] !== undefined && typeof body[name] !== 'string') {
      return refuse(`${name} must be text`);
    }
  }
  const read = (name: string) => ((body[name] as string | undefined) ?? '').trim();
  const [submissionId, delivery, attempt, enrollmentId, studentId] = fields.map(read);
  const iicrcMemberNumber = read('iicrcMemberNumber');
  const initiatedByAdminEmail = session.email;

  if (enrollmentId || studentId || iicrcMemberNumber) {
    if (submissionId || delivery || attempt) {
      return refuse('Send a report, or answer for an earlier one, not both in one request.');
    }
    if (!isUuidParam(enrollmentId) || !isUuidParam(studentId) || !iicrcMemberNumber) {
      return refuse('A valid enrollmentId, studentId and iicrcMemberNumber are required');
    }
    return runSend(request, {
      enrollmentId,
      studentId,
      iicrcMemberNumber,
      initiatedByAdminEmail,
    });
  }

  if (!isUuidParam(submissionId)) {
    return refuse(
      'A valid submissionId, or enrollmentId, studentId and iicrcMemberNumber, is required'
    );
  }

  if (delivery || attempt) {
    if ((delivery !== 'sent' && delivery !== 'not_sent') || !attempt) {
      return refuse('An answer needs delivery ("sent" or "not_sent") and the attempt it is about.');
    }
    const result = await answerDelivery({
      submissionId,
      attempt,
      answer: delivery,
      adminEmail: session.email,
    });
    if (result === 'not_found') return refuse('Submission not found', 404);
    if (result === 'conflict') {
      return refuse(
        'This email has changed since the page was opened, so your answer was not used. The list now shows how it stands.',
        409
      );
    }
    if (delivery === 'sent') return NextResponse.json({ ok: true, status: 'sent' });
  }

  return runSend(request, { submissionId, initiatedByAdminEmail });
}
