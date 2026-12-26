'use client';

import { LogOut } from 'lucide-react';
import { usePathname } from 'next/navigation';

import { useAuth } from '@/components/auth/auth-provider';
import { CampusSidebarNavLink } from '@/components/layout/CampusSidebarNavLink';
import { LearnerContextualNavBlock } from '@/components/layout/LearnerContextualNavBlock';
import { ViewModeToggle } from '@/components/layout/ViewModeToggle';
import {
  CAMPUS_ASIDE_CLASS,
  CAMPUS_SHELL_KICKER_CLASS,
  CAMPUS_SHELL_MUTED_CLASS,
  CAMPUS_SHELL_SECTION_TITLE_CLASS,
  CAMPUS_SIDEBAR_DIVIDER_CLASS,
  CAMPUS_SIDEBAR_FOOTER_CLASS,
  CAMPUS_SIDEBAR_HEADER_CLASS,
  CAMPUS_SIDEBAR_SCROLL_CLASS,
  campusNavLinkClassName,
} from '@/lib/campus-shell';
import { getDashboardSectionLabel } from '@/lib/dashboard-nav-active';
import { useLearnerContextualNavEntitlements } from '@/components/layout/LearnerContextualNavProvider';
import {
  LEARNER_NAV_ACCOUNT,
  LEARNER_NAV_MEMBER_HQ,
  LEARNER_NAV_PRIMARY,
  LEARNER_NAV_RECORDS,
} from '@/lib/learner-nav';

export function LMSContextPanel() {
  const pathname = usePathname();
  const { user } = useAuth();
  const ent = useLearnerContextualNavEntitlements();
  const section = getDashboardSectionLabel(pathname);
  const primaryNav = ent.showMemberHqLink
    ? [LEARNER_NAV_PRIMARY[0], LEARNER_NAV_MEMBER_HQ, ...LEARNER_NAV_PRIMARY.slice(1)]
    : LEARNER_NAV_PRIMARY;

  return (
    <aside className={CAMPUS_ASIDE_CLASS}>
      <div className={CAMPUS_SIDEBAR_HEADER_CLASS}>
        <p className={CAMPUS_SHELL_KICKER_CLASS}>CARSI</p>
        <p className={`mt-1.5 ${CAMPUS_SHELL_SECTION_TITLE_CLASS}`}>{section}</p>
        <p className={`mt-1 ${CAMPUS_SHELL_MUTED_CLASS}`}>Your learning</p>
        <div className="mt-3">
          <ViewModeToggle tone="light" />
        </div>
      </div>

      <div className={CAMPUS_SIDEBAR_SCROLL_CLASS}>
        <nav className="flex flex-col gap-0.5" aria-label="Learner navigation">
          {primaryNav.map((item) => (
            <CampusSidebarNavLink key={item.href} item={item} pathname={pathname} />
          ))}

          <div className={CAMPUS_SIDEBAR_DIVIDER_CLASS} />

          {LEARNER_NAV_RECORDS.map((item) => (
            <CampusSidebarNavLink key={item.href} item={item} pathname={pathname} />
          ))}

          <LearnerContextualNavBlock />
        </nav>
      </div>

      <div className={CAMPUS_SIDEBAR_FOOTER_CLASS}>
        <nav className="flex flex-col gap-0.5" aria-label="Account">
          {LEARNER_NAV_ACCOUNT.map((item) => (
            <CampusSidebarNavLink key={item.href} item={item} pathname={pathname} />
          ))}
        </nav>
        <a
          href="/api/auth/logout"
          data-testid="dashboard-sign-out"
          className={campusNavLinkClassName(false, 'mt-0.5 w-full text-left')}
          title={user?.email ? `Sign out (${user.email})` : 'Sign out'}
        >
          <LogOut className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
          <span className="min-w-0 truncate">Sign out</span>
        </a>
      </div>
    </aside>
  );
}
