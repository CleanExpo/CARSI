'use client';

import Link from 'next/link';

import { CAMPUS_NAV_ACTIVE_DOT_CLASS, campusNavLinkClassName } from '@/lib/campus-shell';
import { isDashboardNavActive } from '@/lib/dashboard-nav-active';
import type { LearnerNavItem } from '@/lib/learner-nav';

/**
 * LMS sidebar row link — shared by {@link LMSContextPanel} and {@link LearnerContextualNavBlock}.
 */
export function CampusSidebarNavLink({
  item,
  pathname,
  className,
}: {
  item: LearnerNavItem;
  pathname: string;
  className?: string;
}) {
  const active = isDashboardNavActive(pathname, item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className={campusNavLinkClassName(active, className)}
      aria-current={active ? 'page' : undefined}
    >
      <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {active ? <span className={CAMPUS_NAV_ACTIVE_DOT_CLASS} aria-hidden /> : null}
    </Link>
  );
}
