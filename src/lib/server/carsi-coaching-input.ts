/**
 * Shared limits for what a coaching member can send us. Every portal write goes through these, so
 * one oversized or looping request cannot fill the database, break a column limit (a 500), or bury
 * the coach's inbox.
 */
import { NextResponse } from 'next/server';

import { applyDurableRateLimit, retryAfterSeconds } from '@/lib/server/durable-rate-limit';

/** Long answers: assessment, goals, notes. Generous for a person, small for a script. */
export const COACHING_TEXT_MAX = 5000;

/** The label of the first field over its limit, or null when every field fits. */
export function firstTooLong(
  fields: ReadonlyArray<readonly [label: string, value: string, max?: number]>
): string | null {
  const over = fields.find(([, value, max = COACHING_TEXT_MAX]) => value.length > max);
  return over
    ? `${over[0]} is too long. Keep it under ${over[2] ?? COACHING_TEXT_MAX} characters.`
    : null;
}

export function badRequest(detail: string): NextResponse {
  return NextResponse.json({ detail }, { status: 400 });
}

/** The request body as an object. Null for invalid JSON, an array or a bare value. */
export async function readJsonObject(request: Request): Promise<Record<string, unknown> | null> {
  const body = (await request.json().catch(() => null)) as unknown;
  return body && typeof body === 'object' && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

const HOUR = 60 * 60 * 1000;

/** Per member, per hour. The first two email the coach; checkout opens a Stripe session. */
const HOURLY_LIMITS = {
  'session-prep': 10,
  'growth-quote': 5,
  'ask-coach': 30,
  checkout: 20,
} as const;

/** A 429 response when this member has used up the hour's allowance, otherwise null. */
export async function coachingRateLimit(
  bucket: keyof typeof HOURLY_LIMITS,
  userId: string
): Promise<NextResponse | null> {
  const { ok, resetAt } = await applyDurableRateLimit(
    `coaching:${bucket}:${userId}`,
    HOURLY_LIMITS[bucket],
    HOUR
  );
  if (ok) return null;
  return NextResponse.json(
    { detail: 'That is a lot of requests in a short time. Please try again in an hour.' },
    { status: 429, headers: { 'Retry-After': retryAfterSeconds(resetAt) } }
  );
}

/**
 * A web address a member typed. `facebook.com/page` becomes https; anything that is not http(s)
 * is refused, because these are shown as links to the coach and to the member.
 */
export function normaliseMemberUrl(raw: string): { ok: true; url: string } | { ok: false } {
  const value = raw.trim();
  if (!value) return { ok: true, url: '' };
  const candidate = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
  try {
    const { protocol, hostname } = new URL(candidate);
    if ((protocol !== 'http:' && protocol !== 'https:') || !hostname.includes('.')) {
      return { ok: false };
    }
    return { ok: true, url: candidate };
  } catch {
    return { ok: false };
  }
}
