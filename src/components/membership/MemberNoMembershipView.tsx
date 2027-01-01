import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { DashboardPageReady } from '@/components/dashboard/DashboardPageReady';
import { YEARLY_MEMBERSHIP_HREF, YEARLY_MEMBERSHIP_MEMBER_HQ } from '@/lib/membership-marketing';
import type { MemberDashboardState } from '@/lib/server/member-dashboard-state';

const COPY = {
  none: {
    kicker: 'Yearly membership',
    title: 'You don’t have a yearly membership yet',
    body: 'Membership includes every published CARSI course for 12 months. Courses you have already bought or enrolled in are in My Learning.',
    cta: { href: YEARLY_MEMBERSHIP_HREF, label: 'See yearly membership' },
  },
  lapsed: {
    kicker: 'Membership ended',
    title: 'Your yearly membership has ended',
    body: 'You keep the courses you enrolled in, your progress and your certificates. Renew to enrol in new courses at no extra charge.',
    cta: { href: YEARLY_MEMBERSHIP_HREF, label: 'Renew yearly membership' },
  },
  unavailable: {
    kicker: 'Yearly membership',
    title: 'We couldn’t check your membership just now',
    body: 'This is a problem on our side. Try again in a moment, or email support@carsi.com.au if this keeps happening.',
    cta: { href: YEARLY_MEMBERSHIP_MEMBER_HQ, label: 'Try again' },
  },
} as const;

/** `/dashboard/membership` for someone without an active membership. Never implies a payment. */
export function MemberNoMembershipView({
  state,
}: {
  state: Exclude<MemberDashboardState, 'member' | 'pending'>;
}) {
  const copy = COPY[state];
  return (
    <main className="learner-home -mx-4 w-[calc(100%+2rem)] min-w-0 px-4 pb-16 text-slate-900 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:-mx-10 lg:w-[calc(100%+5rem)] lg:px-10">
      <DashboardPageReady />
      <section className="learner-home-surface learner-home-card overflow-hidden rounded-[1.25rem]">
        <div className="px-7 py-8">
          <p className="bg-gradient-to-r from-sky-200 via-cyan-200 to-indigo-200 bg-clip-text text-[11px] font-semibold tracking-[0.2em] text-transparent uppercase">
            {copy.kicker}
          </p>
          <h1 className="mt-3 text-[1.5rem] font-semibold tracking-[-0.02em] text-white">
            {copy.title}
          </h1>
          <p className="mt-3 max-w-xl text-[15px] leading-6 text-slate-300/80">{copy.body}</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            {/* A plain link for "Try again": a client navigation to the same page can be a no-op. */}
            {state === 'unavailable' ? (
              <a href={copy.cta.href} className={primary}>
                {copy.cta.label}
              </a>
            ) : (
              <Link href={copy.cta.href} className={primary}>
                {copy.cta.label}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            )}
            <Link
              href="/dashboard/student"
              className="inline-flex items-center justify-center rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-[13px] font-semibold text-sky-100 transition hover:border-sky-200/40 hover:bg-white/10"
            >
              Open My Learning
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}

const primary =
  'inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-white via-sky-50 to-white px-5 py-2.5 text-[13px] font-semibold text-slate-950 shadow-[0_10px_28px_-10px_rgba(56,189,248,0.8)] transition hover:from-sky-50 hover:to-white';
