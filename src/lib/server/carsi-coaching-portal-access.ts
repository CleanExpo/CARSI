import { isLmsClaimsAllowedAdminPanel } from '@/lib/admin/admin-panel-access';
import type { SessionClaims } from '@/lib/auth/session-jwt';
import { carsiCoachingMonthlyPath } from '@/lib/marketing/carsi-coaching-monthly';
import { decideCoachingPortalEntitlement } from '@/lib/server/carsi-coaching-entitlement';
import { coachingPortalCanEdit } from '@/lib/server/carsi-coaching-portal-edit';
import { readCoachingSessionPrepNotes } from '@/lib/server/carsi-coaching-session-prep';
import {
  getCoachingPortalRowForUser,
  workspaceFromRow,
} from '@/lib/server/carsi-coaching-subscription-store';

export type CoachingPortalAccessMode = 'subscriber' | 'staff_preview' | 'locked';

export type CoachingPortalAccess = {
  mode: CoachingPortalAccessMode;
  entitled: boolean;
  canEdit: boolean;
  subscribeUrl: string;
  subscription: {
    status: string | null;
    startedAt: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    /** Has a Stripe customer, so the billing portal can open even without access. */
    canManageBilling: boolean;
    /** Access is lost or at risk until the latest payment is settled. */
    paymentDue: boolean;
  } | null;
  workspace: ReturnType<typeof workspaceFromRow>;
};

export async function getCoachingPortalAccess(
  claims: SessionClaims
): Promise<CoachingPortalAccess> {
  const row = await getCoachingPortalRowForUser(claims.sub);
  const entitlement = decideCoachingPortalEntitlement(
    row ? { status: row.status, currentPeriodEnd: row.currentPeriodEnd } : null
  );

  const staffPreview = isLmsClaimsAllowedAdminPanel(claims);
  const entitled = entitlement.entitled;
  const mode: CoachingPortalAccessMode = entitled
    ? 'subscriber'
    : staffPreview
      ? 'staff_preview'
      : 'locked';

  return {
    mode,
    entitled,
    canEdit: coachingPortalCanEdit(claims, entitled),
    subscribeUrl: carsiCoachingMonthlyPath,
    subscription: row
      ? {
          status: row.status,
          startedAt: row.createdAt?.toISOString() ?? null,
          currentPeriodEnd: row.currentPeriodEnd?.toISOString() ?? null,
          cancelAtPeriodEnd: row.cancelAtPeriodEnd,
          canManageBilling: Boolean(row.stripeCustomerId?.trim()),
          paymentDue: row.status === 'past_due' || row.status === 'unpaid',
        }
      : null,
    workspace: await (async () => {
      const sessionPrepNotes = await readCoachingSessionPrepNotes(claims.sub);
      if (row) {
        const ws = workspaceFromRow(row);
        return { ...ws, sessionPrepNotes: ws.sessionPrepNotes.trim() || sessionPrepNotes };
      }
      return {
        horizontalSummary: '',
        directionSummary: '',
        sessionPrepNotes,
        monthlyActions: [],
      };
    })(),
  };
}
