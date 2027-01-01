import { NextRequest, NextResponse } from 'next/server';

import { coachingRateLimit, readJsonObject } from '@/lib/server/carsi-coaching-input';
import { submitCoachingGrowthQuoteRequest } from '@/lib/server/carsi-coaching-growth-quote';
import { requireCoachingPortalEditor } from '@/lib/server/carsi-coaching-portal-gate';

export async function POST(request: NextRequest) {
  const gate = await requireCoachingPortalEditor(request);
  if ('error' in gate) return gate.error;
  const claims = gate.claims;

  const body = await readJsonObject(request);
  if (typeof body?.serviceId !== 'string' || !body.serviceId.trim()) {
    return NextResponse.json({ detail: 'Select a service.' }, { status: 400 });
  }

  const limited = await coachingRateLimit('growth-quote', claims.sub);
  if (limited) return limited;

  const result = await submitCoachingGrowthQuoteRequest(claims, {
    serviceId: body.serviceId,
    message: typeof body.message === 'string' ? body.message : '',
  });

  if (!result.ok) {
    return NextResponse.json(
      { detail: result.detail },
      { status: result.code === 'not_sent' ? 502 : 400 }
    );
  }

  return NextResponse.json({ ok: true });
}
