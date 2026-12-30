'use client';

import { LogOut, Menu, MoreHorizontal, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuth } from '@/components/auth/auth-provider';
import { ViewModeToggle } from '@/components/layout/ViewModeToggle';
import { getDashboardSectionLabel, isDashboardNavActive } from '@/lib/dashboard-nav-active';
import {
  LEARNER_MOBILE_TABS,
  LEARNER_NAV_ACCOUNT,
  LEARNER_NAV_PRIMARY,
  LEARNER_NAV_RECORDS,
} from '@/lib/learner-nav';

export function DashboardMobileNav() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const [open, setOpen] = useState(false);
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

  const menuItems = [...LEARNER_NAV_PRIMARY, ...LEARNER_NAV_RECORDS];

  return (
    <>
      <header className="sticky top-0 z-30 flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-[#146fc2] uppercase">
            CARSI
          </p>
          <p className="truncate text-sm font-semibold text-slate-950">{section}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <ViewModeToggle tone="light" />
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700"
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
              className={`flex min-h-11 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium ${
                active ? 'text-[#146fc2]' : 'text-slate-500'
              }`}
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
          // Above Margot (z-50), which otherwise covers Sign out; below the cookie notice (z-60).
          className="fixed inset-0 z-[55] md:hidden"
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
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#146fc2] uppercase">
                  CARSI
                </p>
                <p className="text-sm font-semibold text-slate-950">Your learning</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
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
                    className="mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors"
                    style={
                      active
                        ? { background: '#eef7ff', color: '#146fc2', border: '1px solid #b8dbfb' }
                        : { color: '#475569', border: '1px solid transparent' }
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-slate-200 p-2">
              {LEARNER_NAV_ACCOUNT.map((item) => {
                const active = isDashboardNavActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors"
                    style={
                      active
                        ? { background: '#eef7ff', color: '#146fc2', border: '1px solid #b8dbfb' }
                        : { color: '#475569', border: '1px solid transparent' }
                    }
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
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-600 hover:bg-slate-100"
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
