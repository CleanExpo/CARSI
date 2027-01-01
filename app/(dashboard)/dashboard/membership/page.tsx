import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { AnnualMemberDashboardView } from '@/components/membership/AnnualMemberDashboardView';
import { MemberMembershipActivatingView } from '@/components/membership/MemberMembershipActivatingView';
import { MemberNoMembershipView } from '@/components/membership/MemberNoMembershipView';
import { loadAnnualMemberDashboard } from '@/lib/server/annual-member-dashboard';
import { getMemberDashboardState } from '@/lib/server/member-dashboard-state';
import { getServerSessionClaims } from '@/lib/server/session-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Membership & billing | CARSI Learning',
  description:
    'Your yearly CARSI membership dashboard: learning progress, credentials and catalogue access.',
};

export default async function AnnualMemberDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ welcome?: string }>;
}) {
  const claims = await getServerSessionClaims();
  if (!claims?.sub) {
    redirect('/login?next=%2Fdashboard%2Fmembership');
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16 text-center text-slate-700">
        <h1 className="text-xl font-semibold text-slate-950">Member dashboard unavailable</h1>
        <p className="mt-3 text-sm">Learning database is not configured in this environment.</p>
        <Link href="/dashboard" className="mt-6 inline-block text-[#146fc2] underline">
          Back to Home
        </Link>
      </main>
    );
  }

  const state = await getMemberDashboardState(claims.sub);
  if (state === 'pending') return <MemberMembershipActivatingView />;
  if (state !== 'member') return <MemberNoMembershipView state={state} />;

  const data = await loadAnnualMemberDashboard(claims.sub, claims);
  // The membership was confirmed a moment ago, so a null here is a failed read.
  if (!data) return <MemberNoMembershipView state="unavailable" />;

  const { welcome } = await searchParams;
  return <AnnualMemberDashboardView data={data} welcome={welcome === '1'} />;
}
