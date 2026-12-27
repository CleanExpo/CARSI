/**
 * GET /api/lms/subscription/status — real individual membership status.
 *
 * Replaces the `has_subscription: false` stub in app/api/lms/[[...path]]/route.ts
 * (this dedicated route shadows the catch-all). Returns the shape the student
 * dashboard already consumes (`SubData`), extended with membership decision
 * fields for honest UI (grace banner / renew CTA).
 *
 * Signed-out callers get the no-subscription payload. Signed-in callers always
 * receive the real entitlement from the database (purchase gating is separate).
 * Fails closed on any error.
 */

import { NextRequest, NextResponse } from 'next/server';

import { getSessionClaimsFromRequest } from '@/lib/server/auth-from-request';
import { getEntitlements } from '@/lib/server/entitlements';

const NO_SUBSCRIPTION = {
  has_subscription: false,
  status: null as string | null,
  plan: null as string | null,
  current_period_end: null as string | null,
  trial_end: null as string | null,
  reason: 'none' as const,
  cancel_at_period_end: false,
  in_grace: false,
};

export async function GET(request: NextRequest) {
  const claims = await getSessionClaimsFromRequest(request);
  if (!claims) {
    return NextResponse.json(NO_SUBSCRIPTION);
  }

  try {
    const ent = await getEntitlements(claims.sub);
    return NextResponse.json({
      has_subscription: ent.hasActiveMembership,
      status: ent.status,
      plan: ent.status ? 'pro_annual' : null,
      current_period_end: ent.currentPeriodEnd ? ent.currentPeriodEnd.toISOString() : null,
      trial_end: null,
      reason: ent.reason,
      cancel_at_period_end: ent.cancelAtPeriodEnd,
      in_grace: ent.reason === 'grace',
    });
  } catch (error) {
    console.error('[subscription/status] failed (fail-closed):', error);
    return NextResponse.json(
      {
        detail: 'Could not verify membership status.',
        status_check_failed: true,
        has_subscription: false,
        status: null,
        plan: null,
        current_period_end: null,
        trial_end: null,
        reason: 'none' as const,
        cancel_at_period_end: false,
        in_grace: false,
      },
      { status: 503 }
    );
  }
}
