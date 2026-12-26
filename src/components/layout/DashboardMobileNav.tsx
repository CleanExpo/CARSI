'use client';

import { LogOut, Menu, MoreHorizontal, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuth } from '@/components/auth/auth-provider';
import { LearnerContextualNavBlock } from '@/components/layout/LearnerContextualNavBlock';
import { useLearnerContextualNavEntitlements } from '@/components/layout/LearnerContextualNavProvider';
import { ViewModeToggle } from '@/components/layout/ViewModeToggle';
import {
  CAMPUS_FOCUS_RING_CLASS,
  CAMPUS_ICON_BUTTON_CLASS,
  CAMPUS_MOBILE_TAB_ACTIVE_CLASS,
  CAMPUS_MOBILE_TAB_INACTIVE_CLASS,
  CAMPUS_SHELL_KICKER_CLASS,
  campusNavLinkClassName,
} from '@/lib/campus-shell';
import { getDashboardSectionLabel, isDashboardNavActive } from '@/lib/dashboard-nav-active';
import {
  LEARNER_MOBILE_TABS,
  LEARNER_NAV_ACCOUNT,
  LEARNER_NAV_MEMBER_HQ,
  LEARNER_NAV_PRIMARY,
  LEARNER_NAV_RECORDS,
} from '@/lib/learner-nav';
import { cn } from '@/lib/utils';

export function DashboardMobileNav() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ent = useLearnerContextualNavEntitlements();
  const section = getDashboardSectionLabel(pathname);

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  async function handleSignOut() {
    await signOut();
    window.location.assign(new URL('/login', window.location.origin).href);
  }

  const primaryNav = ent.showMemberHqLink
    ? [LEARNER_NAV_PRIMARY[0], LEARNER_NAV_MEMBER_HQ, ...LEARNER_NAV_PRIMARY.slice(1)]
    : LEARNER_NAV_PRIMARY;
  const menuItems = [...primaryNav, ...LEARNER_NAV_RECORDS];

  return (
    <>
      <header className="sticky top-0 z-30 flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <div className="min-w-0">
          <p className={CAMPUS_SHELL_KICKER_CLASS}>CARSI</p>
          <p className="truncate text-sm font-semibold text-slate-950">{section}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ViewModeToggle tone="light" />
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={cn(CAMPUS_ICON_BUTTON_CLASS, 'h-10 w-10')}
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </header>

      <nav
        className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Primary"
      >
        {LEARNER_MOBILE_TABS.map((item) => {
          const active = isDashboardNavActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium',
                'motion-safe:active:scale-95 motion-reduce:active:scale-100 transition-transform duration-100',
                CAMPUS_FOCUS_RING_CLASS,
                active ? CAMPUS_MOBILE_TAB_ACTIVE_CLASS : CAMPUS_MOBILE_TAB_INACTIVE_CLASS
              )}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-5 w-5" aria-hidden />
              {item.label}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-slate-500"
          aria-label="More"
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden />
          More
        </button>
      </nav>

      {open ? (
        <div
          className="fixed inset-0 z-50 md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation"
        >
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/40"
            aria-label="Close navigation menu"
            onClick={() => setOpen(false)}
          />
          <div className="absolute top-0 right-0 flex h-full w-[min(100%,280px)] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
              <div>
                <p className={CAMPUS_SHELL_KICKER_CLASS}>CARSI</p>
                <p className="text-sm font-semibold text-slate-950">Your learning</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className={cn(CAMPUS_ICON_BUTTON_CLASS, 'h-9 w-9 text-slate-600')}
                aria-label="Close menu"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-4" aria-label="All sections">
              {menuItems.map((item) => {
                const active = isDashboardNavActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={campusNavLinkClassName(active, 'mb-0.5')}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    {item.label}
                  </Link>
                );
              })}
              <LearnerContextualNavBlock showDivider />
            </nav>

            <div className="border-t border-slate-200 p-2">
              {LEARNER_NAV_ACCOUNT.map((item) => {
                const active = isDashboardNavActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={campusNavLinkClassName(active, 'mb-0.5')}
                    aria-current={active ? 'page' : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    {item.label}
                  </Link>
                );
              })}
              <button
                type="button"
                data-testid="mobile-dashboard-sign-out"
                onClick={() => void handleSignOut()}
                className={campusNavLinkClassName(false, 'w-full text-left')}
              >
                <LogOut className="h-4 w-4" aria-hidden />
                Sign out
                {user?.email ? (
                  <span className="ml-auto truncate text-xs text-slate-400">{user.email}</span>
                ) : null}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
