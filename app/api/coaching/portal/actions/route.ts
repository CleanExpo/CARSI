import { NextRequest, NextResponse } from 'next/server';

import type { CoachingActionStatus } from '@/lib/coaching-portal/types';
import { getSessionClaimsFromRequest } from '@/lib/server/auth-from-request';
import { badRequest, firstTooLong, readJsonObject } from '@/lib/server/carsi-coaching-input';
import {
  deleteCoachingActionForUser,
  listCoachingActionsForUser,
  upsertCoachingActionForUser,
} from '@/lib/server/carsi-coaching-actions-store';
import { requireCoachingPortalEditor } from '@/lib/server/carsi-coaching-portal-gate';
import { isUuidParam } from '@/lib/server/uuid-param';

function parseStatus(raw: unknown): CoachingActionStatus {
  if (raw === 'todo' || raw === 'in_progress' || raw === 'done' || raw === 'blocked') return raw;
  return 'todo';
}

export async function GET(request: NextRequest) {
  const claims = await getSessionClaimsFromRequest(request);
  if (!claims) return NextResponse.json({ detail: 'Sign in required.' }, { status: 401 });
  const items = await listCoachingActionsForUser(claims.sub);
  return NextResponse.json({ items });
}

export async function POST(request: NextRequest) {
  const gate = await requireCoachingPortalEditor(request);
  if ('error' in gate) return gate.error;
  const claims = gate.claims;

  const body = await readJsonObject(request);
  if (!body || typeof body.title !== 'string' || !body.title.trim()) {
    return NextResponse.json({ detail: 'Title required.' }, { status: 400 });
  }

  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (id && !isUuidParam(id)) return NextResponse.json({ detail: 'Not found.' }, { status: 404 });
  const description = typeof body.description === 'string' ? body.description : null;
  const progressNote = typeof body.progressNote === 'string' ? body.progressNote : null;
  const priority = typeof body.priority === 'string' ? body.priority : null;
  const tooLong = firstTooLong([
    ['Title', body.title, 500],
    ['Description', description ?? ''],
    ['Note', progressNote ?? ''],
    ['Priority', priority ?? '', 32],
  ]);
  if (tooLong) return badRequest(tooLong);
  const dueDate = typeof body.dueDate === 'string' && body.dueDate ? new Date(body.dueDate) : null;
  if (dueDate && Number.isNaN(dueDate.getTime())) return badRequest('The due date is not valid.');

  const result = await upsertCoachingActionForUser(claims.sub, {
    id: id || undefined,
    title: body.title,
    description,
    status: parseStatus(body.status),
    priority,
    progressNote,
    dueDate,
  });
  if (!result.ok) {
    // Marketing-pack rows the member can see, but only the coach can move (GP-634).
    if ('reason' in result && result.reason === 'awaiting_coach') {
      return NextResponse.json(
        { detail: 'This action is waiting for your coach to approve it.' },
        { status: 409 }
      );
    }
    // A coach draft, review record or hidden learning row is answered exactly like a
    // row that does not exist (GP-629).
    return NextResponse.json({ detail: 'Not found.' }, { status: 404 });
  }

  const items = await listCoachingActionsForUser(claims.sub);
  return NextResponse.json({ items });
}

export async function DELETE(request: NextRequest) {
  const gate = await requireCoachingPortalEditor(request);
  if ('error' in gate) return gate.error;
  const claims = gate.claims;

  const id = request.nextUrl.searchParams.get('id');
  if (!id) return badRequest('Missing id.');
  if (!isUuidParam(id)) return NextResponse.json({ detail: 'Not found.' }, { status: 404 });

  const ok = await deleteCoachingActionForUser(claims.sub, id);
  if (!ok) return NextResponse.json({ detail: 'Not found.' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
