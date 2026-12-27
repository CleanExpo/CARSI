import {
  BookOpen,
  ChevronRight,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  Shield,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { APPROVED_FOR_IICRC_CECS } from '@/lib/iicrc/approved-wording';
import {
  YEARLY_MEMBERSHIP_HREF,
  YEARLY_MEMBERSHIP_NAV_LABEL,
} from '@/lib/membership-marketing';
import type { MembershipDecisionReason } from '@/lib/server/entitlements';

const FEATURE_GROUPS = [
  {
    title: 'Full library access',
    items: [
      '100% access to every published CARSI course for one learner',
      'Water damage, structural drying, mould, fire and smoke, HVAC, and cleaning topics',
      'Introductory through specialist levels — enrol in each course you want to start',
    ],
  },
  {
    title: 'Proof and professional development',
    items: [
      'PDF certificate for every course you complete',
      `CEC tracking for courses ${APPROVED_FOR_IICRC_CECS} where stated`,
      'Public certificate verification links you can share with employers',
    ],
  },
  {
    title: 'Learning experience',
    items: [
      'Resume lessons across devices from your learner dashboard',
      'Optional monthly recognition board (off unless you opt in from profile)',
      'Priority email support for membership billing and access questions',
    ],
  },
] as const;

const QUICK_LINKS = [
  {
    href: '/courses',
    label: 'Course catalogue',
    icon: BookOpen,
    desc: 'See every course before you join',
  },
  {
    href: '/dashboard/membership',
    label: 'Member HQ',
    icon: LayoutDashboard,
    desc: 'For active yearly members',
  },
  {
    href: '/help',
    label: 'Help centre',
    icon: HelpCircle,
    desc: 'Billing, access and technical support',
  },
  {
    href: '/terms',
    label: 'Terms of Service',
    icon: Shield,
    desc: 'Subscriptions, refunds and cancellation',
  },
] as const;

function StatusBanner({
  status,
  periodEnd,
}: {
  status: MembershipDecisionReason | null;
  periodEnd: Date | null;
}) {
  if (status === 'active') {
    return (
      <p className="rounded-xl border border-[#9fdab8] bg-[#f1fbf5] px-4 py-3 text-sm font-medium text-[#1b5e37]">
        Your membership is active — every published course is included with no extra course payment.
      </p>
    );
  }
  if (status === 'grace') {
    return (
      <p className="rounded-xl border border-[#f2cf8f] bg-[#fff8ed] px-4 py-3 text-sm font-medium text-[#7a3500]">
        Your payment is past due. You still have full access during CARSI&apos;s 7-day grace period
        {periodEnd ? ` (current period ends ${periodEnd.toLocaleDateString('en-AU')})` : ''}. Update
        billing to avoid interruption — progress and certificates are always kept.
      </p>
    );
  }
  if (status === 'lapsed') {
    return (
      <p className="rounded-xl border border-[#f2b8b8] bg-[#fff5f5] px-4 py-3 text-sm font-medium text-[#8a1c1c]">
        Your membership has lapsed. Renew below to enrol in new courses. Existing enrolments,
        progress and certificates stay on your account.
      </p>
    );
  }
  return (
    <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-relaxed text-slate-700">
      Best for professionals planning multiple courses, refreshing knowledge across disciplines, or
      tracking IICRC CECs over a year — without paying per course.
    </p>
  );
}

export function SubscribePlanSection({
  planName,
  price,
  suffix,
  helper,
  valueAnchor,
  status,
  periodEnd,
  cta,
}: {
  planName: string;
  price: number;
  suffix: string;
  helper: string;
  valueAnchor: ReactNode;
  status: MembershipDecisionReason | null;
  periodEnd: Date | null;
  cta: ReactNode;
}) {
  return (
    <section
      id="membership-plan"
      className="scroll-mt-24 bg-[#f6f8fb] px-4 pt-6 pb-20 sm:px-6"
      aria-labelledby="subscribe-plan-title"
    >
      <div className="mx-auto w-[92%] sm:w-[88%] lg:w-[80%] max-w-[1680px]">
        <nav aria-label="Breadcrumb" className="mb-8 text-sm text-slate-500">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/" className="font-medium text-[#146fc2] hover:underline">
                Home
              </Link>
            </li>
            <li aria-hidden className="text-slate-400">
              /
            </li>
            <li className="font-medium text-slate-800" aria-current="page">
              Yearly membership
            </li>
          </ol>
        </nav>

        <div className="grid gap-10 lg:grid-cols-[1fr_minmax(320px,400px)] lg:items-start">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#b8dbfb] bg-white px-3 py-1 text-xs font-semibold tracking-wide text-[#146fc2] uppercase shadow-sm">
              <GraduationCap className="h-3.5 w-3.5" aria-hidden />
              Professional learning
            </span>
            <h2
              id="subscribe-plan-title"
              className="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-[2.15rem]"
            >
              {planName}
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
              One annual subscription unlocks the full CARSI catalogue for a single learner. Enrol
              in each course you want to take — membership covers access; certificates and approved
              CEC hours apply only where the product states them.
            </p>

            <div className="mt-10 space-y-8">
              {FEATURE_GROUPS.map((group) => (
                <div key={group.title}>
                  <h3 className="text-lg font-semibold text-slate-950">{group.title}</h3>
                  <ul className="mt-3 space-y-2">
                    {group.items.map((item) => (
                      <li key={item} className="flex gap-2 text-sm leading-relaxed text-slate-700">
                        <span className="mt-0.5 shrink-0 font-semibold text-[#146fc2]" aria-hidden>
                          ✓
                        </span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="mt-12">
              <h3 className="text-lg font-semibold text-slate-950">Related links</h3>
              <p className="mt-1 text-sm text-slate-600">
                Explore the library or read policies before you checkout.
              </p>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {QUICK_LINKS.map((link) => {
                  const Icon = link.icon;
                  return (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="group flex h-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-[#146fc2]/35 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#146fc2]"
                      >
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#e8f3fc] text-[#146fc2]">
                          <Icon className="h-5 w-5" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1 text-sm font-semibold text-slate-950">
                            {link.label}
                            <ChevronRight
                              className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-[#146fc2]"
                              aria-hidden
                            />
                          </span>
                          <span className="mt-0.5 block text-xs leading-snug text-slate-600">
                            {link.desc}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          <aside className="lg:sticky lg:top-8">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)]">
              <div className="border-b border-slate-100 bg-gradient-to-br from-[#0e2a4d] to-[#146fc2] px-6 py-5 text-white">
                <p className="text-xs font-semibold tracking-[0.14em] text-sky-200 uppercase">
                  Annual plan
                </p>
                <p className="mt-2 flex items-baseline gap-2">
                  <span className="text-4xl font-bold tabular-nums">${price}</span>
                  <span className="text-sm text-sky-100">{suffix}</span>
                </p>
                <p className="mt-1 text-sm text-sky-100/90">{helper}</p>
              </div>
              <div className="space-y-5 p-6">
                {valueAnchor}
                <StatusBanner status={status} periodEnd={periodEnd} />
                {cta}
                <p className="border-t border-slate-100 pt-4 text-center text-xs leading-relaxed text-slate-500">
                  Prefer one course?{' '}
                  <Link href="/courses" className="font-semibold text-[#146fc2] hover:underline">
                    Browse and buy individually
                  </Link>
                  <br className="hidden sm:block" />
                  <span className="sm:ml-1">
                    <Link href="/privacy" className="font-medium text-[#146fc2] hover:underline">
                      Privacy
                    </Link>
                    {' · '}
                    <Link href="/login" className="font-medium text-[#146fc2] hover:underline">
                      Sign in
                    </Link>
                  </span>
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
