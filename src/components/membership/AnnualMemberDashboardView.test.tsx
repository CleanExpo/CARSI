import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/dashboard/DashboardPageReady', () => ({ DashboardPageReady: () => null }));

import { AnnualMemberDashboardView } from '@/components/membership/AnnualMemberDashboardView';
import type { AnnualMemberDashboardData } from '@/lib/server/annual-member-dashboard';

type Membership = AnnualMemberDashboardData['membership'];
function html(membership: Partial<Membership>, welcome = false) {
  const data = {
    claims: { sub: 'u1' },
    user: { fullName: 'Sam Example', email: 'sam@example.test' },
    membership: {
      reason: 'active',
      status: 'active',
      currentPeriodEnd: new Date('2027-06-01T00:00:00Z'),
      cancelAtPeriodEnd: false,
      memberSince: new Date('2026-06-01T00:00:00Z'),
      ...membership,
    },
    cataloguePublishedCount: 12,
    summary: null,
    resume: null,
    renewal: null,
    recommendations: [],
    learningJourney: null,
    enrollmentsFailed: false,
  } as unknown as AnnualMemberDashboardData;
  return renderToStaticMarkup(<AnnualMemberDashboardView data={data} welcome={welcome} />);
}

describe('AnnualMemberDashboardView', () => {
  it('shows a paying member the yearly price, the renewal date and billing', () => {
    const page = html({});
    expect(page).toContain('per year');
    expect(page).toContain('Renews on');
    expect(page).toContain('1 June 2027');
    expect(page).toContain('Manage billing');
  });

  it('shows a membership CARSI set up as having no price, renewal or billing', () => {
    const page = html({ status: 'granted' });
    expect(page).toContain('Set up by CARSI');
    expect(page).toContain('Access until');
    expect(page).not.toContain('per year');
    expect(page).not.toContain('Renews');
    expect(page).not.toContain('Manage billing');
  });

  it('says access ends, not renews, once the member has cancelled', () => {
    const page = html({ cancelAtPeriodEnd: true });
    expect(page).toContain('set to cancel');
    expect(page).not.toContain('Renews on');
  });

  it('warns about a past due payment', () => {
    expect(html({ reason: 'grace', status: 'past_due' })).toContain('past due');
  });

  it('welcomes only on the first visit after checkout', () => {
    expect(html({}, true)).toContain('Your yearly membership is active');
    expect(html({})).not.toContain('Welcome to membership');
  });
});
