import { NextRequest, NextResponse } from 'next/server';

import {
  COACHING_SOCIAL_FIELDS,
  coachingProfileMeetsRequired,
  EMPTY_COACHING_BUSINESS_PROFILE,
  type CoachingBusinessProfileForm,
} from '@/lib/coaching-portal/business-profile';
import { prisma } from '@/lib/prisma';
import { getSessionClaimsFromRequest } from '@/lib/server/auth-from-request';
import {
  badRequest,
  firstTooLong,
  normaliseMemberUrl,
  readJsonObject,
} from '@/lib/server/carsi-coaching-input';
import { requireCoachingPortalEditor } from '@/lib/server/carsi-coaching-portal-gate';

const FIELDS = Object.keys(
  EMPTY_COACHING_BUSINESS_PROFILE
) as (keyof CoachingBusinessProfileForm)[];
const URL_FIELDS = new Set<keyof CoachingBusinessProfileForm>([
  'website',
  ...COACHING_SOCIAL_FIELDS.map((f) => f.key),
]);

/** Column limits in `carsi_coaching_business_profiles`; everything else is long text. */
const FIELD_MAX: Partial<Record<keyof CoachingBusinessProfileForm, number>> = {
  businessName: 255,
  industry: 120,
  location: 255,
  yearsInBusiness: 64,
  businessSize: 64,
  employeeCount: 64,
};

function readProfile(
  body: Record<string, unknown>
): { ok: true; form: CoachingBusinessProfileForm } | { ok: false; detail: string } {
  const form = { ...EMPTY_COACHING_BUSINESS_PROFILE };
  for (const key of FIELDS) {
    let value = typeof body[key] === 'string' ? body[key].trim() : '';
    const isUrl = URL_FIELDS.has(key);
    if (isUrl) {
      const parsed = normaliseMemberUrl(value);
      if (!parsed.ok) {
        return { ok: false, detail: `“${value.slice(0, 60)}” is not a web address.` };
      }
      value = parsed.url;
    }
    const tooLong = firstTooLong([[fieldLabel(key), value, isUrl ? 500 : FIELD_MAX[key]]]);
    if (tooLong) return { ok: false, detail: tooLong };
    form[key] = value;
  }
  return { ok: true, form };
}

/** 'mainServices' reads as 'Main services'. */
function fieldLabel(key: string): string {
  const words = key
    .replace(/Url$/, ' link')
    .replace(/([A-Z])/g, ' $1')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export async function GET(request: NextRequest) {
  const claims = await getSessionClaimsFromRequest(request);
  if (!claims) return NextResponse.json({ detail: 'Sign in required.' }, { status: 401 });

  const profile = await prisma.carsiCoachingBusinessProfile.findUnique({
    where: { userId: claims.sub },
  });
  return NextResponse.json({ profile });
}

export async function PATCH(request: NextRequest) {
  const gate = await requireCoachingPortalEditor(request);
  if ('error' in gate) return gate.error;
  const claims = gate.claims;

  const body = await readJsonObject(request);
  if (!body) return badRequest('Invalid body.');

  const parsed = readProfile(body);
  if (!parsed.ok) return badRequest(parsed.detail);
  const { form } = parsed;

  const completedAt =
    body.markComplete === true || coachingProfileMeetsRequired(form) ? new Date() : undefined;
  const data = {
    ...(Object.fromEntries(FIELDS.map((key) => [key, form[key] || null])) as Record<
      keyof CoachingBusinessProfileForm,
      string | null
    >),
    ...(completedAt ? { completedAt } : {}),
  };

  const profile = await prisma.carsiCoachingBusinessProfile.upsert({
    where: { userId: claims.sub },
    create: { userId: claims.sub, ...data, completedAt: completedAt ?? null },
    update: data,
  });

  return NextResponse.json({ profile });
}
