import type { Metadata } from 'next';

import { StudentDashboardPageClient } from '@/components/dashboard/StudentDashboardPageClient';
import { getEntitlements } from '@/lib/server/entitlements';
import { getMemberCatalogueSnapshotForUser } from '@/lib/server/member-catalogue-snapshot';
import { getServerSessionClaims } from '@/lib/server/session-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Learning | CARSI Learning',
  description: 'Your enrolled courses, progress, and certificates.',
};

export default async function StudentDashboardPage() {
  const claims = await getServerSessionClaims();
  const userId = claims?.sub;
  const dbReady = Boolean(userId && process.env.DATABASE_URL?.trim());

  const entitlements = userId && dbReady ? await getEntitlements(userId) : null;
  const memberSnapshot =
    userId && dbReady && entitlements?.hasActiveMembership
      ? await getMemberCatalogueSnapshotForUser(userId)
      : null;

  return (
    <StudentDashboardPageClient
      memberSnapshot={memberSnapshot}
      membership={
        entitlements?.hasActiveMembership
          ? {
              status: entitlements.status,
              reason: entitlements.reason,
              cancelAtPeriodEnd: entitlements.cancelAtPeriodEnd,
            }
          : null
      }
    />
  );
}
