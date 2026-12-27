import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { AnnualMemberDashboardView } from '@/components/membership/AnnualMemberDashboardView';
import { MemberMembershipActivatingView } from '@/components/membership/MemberMembershipActivatingView';
import { loadAnnualMemberDashboard } from '@/lib/server/annual-member-dashboard';
import { getServerSessionClaims } from '@/lib/server/session-server';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Member headquarters | CARSI Learning',
  description:
    'Your yearly CARSI membership dashboard — learning progress, credentials and catalogue access.',
};

export default async function AnnualMemberDashboardPage() {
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

  const data = await loadAnnualMemberDashboard(claims.sub, claims);
  if (!data) {
    return <MemberMembershipActivatingView />;
  }

  return <AnnualMemberDashboardView data={data} />;
}
