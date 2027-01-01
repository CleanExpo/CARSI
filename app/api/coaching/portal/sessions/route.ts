import { NextRequest, NextResponse } from 'next/server';

import { prisma } from '@/lib/prisma';
import { getSessionClaimsFromRequest } from '@/lib/server/auth-from-request';
import { badRequest, firstTooLong, readJsonObject } from '@/lib/server/carsi-coaching-input';
import { getCoachingPortalAccess } from '@/lib/server/carsi-coaching-portal-access';
import { requireCoachingPortalEditor } from '@/lib/server/carsi-coaching-portal-gate';
import { isUuidParam } from '@/lib/server/uuid-param';

export async function GET(request: NextRequest) {
  const claims = await getSessionClaimsFromRequest(request);
  if (!claims) return NextResponse.json({ detail: 'Sign in required.' }, { status: 401 });

  const [access, sessions] = await Promise.all([
    getCoachingPortalAccess(claims),
    prisma.carsiCoachingSession.findMany({
      where: { userId: claims.sub },
      orderBy: { scheduledAt: 'desc' },
      take: 100,
    }),
  ]);

  return NextResponse.json({
    sessions: sessions.map((s) => ({
      id: s.id,
      scheduledAt: s.scheduledAt.toISOString(),
      durationMinutes: s.durationMinutes,
      coachName: s.coachName,
      // Past members keep their history, not a way into a live call.
      meetingUrl: access.canEdit ? s.meetingUrl : null,
      status: s.status,
      prepResponsesJson: s.prepResponsesJson,
      customerSummary: s.customerSummary,
      decisionsJson: s.decisionsJson,
      followUpAt: s.followUpAt?.toISOString() ?? null,
    })),
  });
}

export async function PATCH(request: NextRequest) {
  const gate = await requireCoachingPortalEditor(request);
  if ('error' in gate) return gate.error;

  const body = await readJsonObject(request);
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : '';
  if (!sessionId) return badRequest('sessionId required.');
  if (!isUuidParam(sessionId)) return NextResponse.json({ detail: 'Not found.' }, { status: 404 });

  const raw = (body?.prep && typeof body.prep === 'object' ? body.prep : {}) as Record<
    string,
    unknown
  >;
  const text = (key: string) => (typeof raw[key] === 'string' ? (raw[key] as string).trim() : '');
  const prep = {
    progress: text('progress'),
    challenges: text('challenges'),
    discuss: text('discuss'),
  };
  const tooLong = firstTooLong([
    ['Progress', prep.progress],
    ['Challenges', prep.challenges],
    ['Topics', prep.discuss],
  ]);
  if (tooLong) return badRequest(tooLong);

  // One UPDATE decides owner and state: a finished or cancelled session is never rewritten.
  const { count } = await prisma.carsiCoachingSession.updateMany({
    where: { id: sessionId, userId: gate.claims.sub, status: 'scheduled' },
    data: { prepResponsesJson: JSON.stringify(prep) },
  });
  if (count === 0) return NextResponse.json({ detail: 'Not found.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
