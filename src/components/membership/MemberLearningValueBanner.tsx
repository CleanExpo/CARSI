'use client';

import { ArrowRight, BookOpen, Sparkles, Wallet } from 'lucide-react';
import Link from 'next/link';

import { MEMBER_CATALOGUE_INTRO } from '@/lib/lms/member-catalogue-ux';
import {
  formatIllustrativeMemberSavings,
  membershipStatusChipLabel,
} from '@/lib/lms/member-learning-value';
import { YEARLY_MEMBERSHIP_MEMBER_HQ } from '@/lib/membership-marketing';
import type { MemberCatalogueSnapshot } from '@/types/member-catalogue-snapshot';
type Props = {
  snapshot: MemberCatalogueSnapshot;
  membership: {
    status: string | null;
    reason: 'active' | 'grace' | 'lapsed' | 'none' | 'unknown';
    cancelAtPeriodEnd: boolean;
  };
  /** Slightly tighter on My Learning below the page title. */
  density?: 'home' | 'learning';
};

export function MemberLearningValueBanner({ snapshot, membership, density = 'home' }: Props) {
  const savings = formatIllustrativeMemberSavings(snapshot.illustrativeSavingsAud);
  const statusLabel = membershipStatusChipLabel(membership);
  const pad = density === 'home' ? 'p-6 sm:p-8' : 'p-5 sm:p-6';

  return (
    <section
      aria-labelledby="member-value-heading"
      className={`relative overflow-hidden rounded-2xl border border-sky-200/80 bg-gradient-to-br from-white via-sky-50/90 to-indigo-50/40 shadow-[0_20px_60px_-32px_rgba(36,144,237,0.35)] ${pad}`}
    >
      <div
        className="pointer-events-none absolute -top-16 -right-12 h-48 w-48 rounded-full bg-sky-300/20 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-indigo-300/15 blur-3xl"
        aria-hidden
      />

      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/80 bg-white/90 px-3 py-1 text-[11px] font-semibold tracking-wide text-[#146fc2] uppercase shadow-sm">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              {statusLabel}
            </span>
            {savings ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/90 bg-emerald-50/90 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                <Wallet className="h-3.5 w-3.5" aria-hidden />
                {savings}+ catalogue value still to enrol
              </span>
            ) : null}
          </div>
          <h2
            id="member-value-heading"
            className="mt-4 text-[1.35rem] font-semibold tracking-tight text-slate-950 sm:text-[1.5rem]"
          >
            Every published course is included in your membership
          </h2>
          <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-600">
            {MEMBER_CATALOGUE_INTRO} Enrol once per course — no per-course payment while your
            membership is active.
          </p>
        </div>
      </div>

      <dl className="relative mt-6 grid grid-cols-3 gap-3 sm:max-w-lg">
        {(
          [
            [snapshot.enrolledCount, 'Enrolled'],
            [snapshot.availableCount, 'Ready to enrol'],
            [snapshot.publishedCount, 'In catalogue'],
          ] as const
        ).map(([value, label]) => (
          <div
            key={label}
            className="rounded-xl border border-white/80 bg-white/70 px-3 py-3.5 shadow-sm backdrop-blur-sm"
          >
            <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
            <dd className="mt-1 text-[1.65rem] leading-none font-semibold text-slate-950 tabular-nums">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="relative mt-6 flex flex-wrap gap-3">
        <Link
          href="/dashboard/courses"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#146fc2] to-[#2490ed] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_12px_28px_-12px_rgba(36,144,237,0.65)] transition hover:brightness-105"
        >
          <BookOpen className="h-4 w-4" aria-hidden />
          Browse included courses
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
        <Link
          href={YEARLY_MEMBERSHIP_MEMBER_HQ}
          className="inline-flex items-center justify-center gap-2 rounded-full border border-slate-200/90 bg-white/90 px-5 py-2.5 text-[13px] font-semibold text-slate-700 transition hover:border-slate-300 hover:text-slate-900"
        >
          Membership &amp; billing
        </Link>
      </div>
    </section>
  );
}
