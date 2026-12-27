import type { Metadata } from 'next';

import { DashboardPathwaysPageContent } from '@/components/lms/DashboardPathwaysPageContent';
import { getDashboardPathwaysForStudent } from '@/lib/server/dashboard-pathways-data';
import { getServerSessionClaims } from '@/lib/server/session-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Learning Pathways | CARSI Learning',
  description:
    'Structured CARSI learning pathways with your progress, next courses, and a path advisor.',
};

export default async function DashboardPathwaysPage() {
  const claims = await getServerSessionClaims();
  const data = await getDashboardPathwaysForStudent(claims?.sub);

  return <DashboardPathwaysPageContent data={data} />;
}
