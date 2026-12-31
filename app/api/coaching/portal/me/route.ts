import { NextRequest, NextResponse } from 'next/server';

import type { CoachingPortalWorkspace } from '@/lib/coaching-portal/types';
import { getSessionClaimsFromRequest } from '@/lib/server/auth-from-request';
import { badRequest, firstTooLong, readJsonObject } from '@/lib/server/carsi-coaching-input';
import { getCoachingPortalAccess } from '@/lib/server/carsi-coaching-portal-access';
import { requireCoachingPortalEditor } from '@/lib/server/carsi-coaching-portal-gate';
import { updateCoachingPortalWorkspace } from '@/lib/server/carsi-coaching-subscription-store';

export async function GET(request: NextRequest) {
  const claims = await getSessionClaimsFromRequest(request);
  if (!claims) {
    return NextResponse.json({ detail: 'Sign in to open the coaching portal.' }, { status: 401 });
  }

  const access = await getCoachingPortalAccess(claims);
  return NextResponse.json(access);
}

export async function PATCH(request: NextRequest) {
  const gate = await requireCoachingPortalEditor(request);
  if ('error' in gate) return gate.error;
  const claims = gate.claims;

  const body = await readJsonObject(request);
  if (!body) return badRequest('Invalid body.');

  // Only what was sent is changed, so an old tab cannot blank a field it never showed.
  const changes: Partial<CoachingPortalWorkspace> = {};
  for (const key of ['horizontalSummary', 'directionSummary', 'sessionPrepNotes'] as const) {
    if (typeof body[key] === 'string') changes[key] = body[key];
  }
  const tooLong = firstTooLong([
    ['What you bring today', changes.horizontalSummary ?? ''],
    ['Direction', changes.directionSummary ?? ''],
    ['Session prep', changes.sessionPrepNotes ?? ''],
  ]);
  if (tooLong) return badRequest(tooLong);

  try {
    const saved = await updateCoachingPortalWorkspace(claims.sub, changes);
    if (!saved) {
      return NextResponse.json(
        { detail: 'This account has no coaching subscription to save to.' },
        { status: 409 }
      );
    }
    return NextResponse.json({ workspace: saved });
  } catch (error) {
    console.error('[coaching/portal/me] save failed', error);
    return NextResponse.json({ detail: 'Failed to save.' }, { status: 500 });
  }
}
