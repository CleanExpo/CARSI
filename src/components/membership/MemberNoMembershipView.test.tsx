import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/components/dashboard/DashboardPageReady', () => ({ DashboardPageReady: () => null }));

import { MemberMembershipActivatingView } from './MemberMembershipActivatingView';
import { MemberNoMembershipView } from './MemberNoMembershipView';

describe('member dashboard without an active membership', () => {
  it('no state claims that a payment was received', () => {
    const pages = [
      renderToStaticMarkup(<MemberMembershipActivatingView />),
      ...(['none', 'lapsed', 'unavailable'] as const).map((state) =>
        renderToStaticMarkup(<MemberNoMembershipView state={state} />)
      ),
    ];
    for (const html of pages) {
      expect(html).not.toMatch(/payment received|confirmed your checkout/i);
    }
  });

  it('offers joining, renewing or retrying to match the state', () => {
    const html = (state: 'none' | 'lapsed' | 'unavailable') =>
      renderToStaticMarkup(<MemberNoMembershipView state={state} />);
    expect(html('none')).toContain('See yearly membership');
    expect(html('lapsed')).toContain('Renew yearly membership');
    expect(html('lapsed')).toContain('your certificates');
    expect(html('unavailable')).toContain('Try again');
    expect(html('unavailable')).not.toContain('href="/membership"');
  });
});
