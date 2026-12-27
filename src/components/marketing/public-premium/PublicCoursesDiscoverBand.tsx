import Link from 'next/link';
import { BookOpen, Layers, Sparkles } from 'lucide-react';

import { PUBLIC_PREMIUM_CONTENT_CLASS } from '@/components/landing/public-shell-width';
import { YEARLY_MEMBERSHIP_HREF } from '@/lib/membership-marketing';
import { subscriptionsEnabled } from '@/lib/server/subscriptions-flag';

export function PublicCoursesDiscoverBand({
  publishedCount,
  cecApprovedCount,
}: {
  publishedCount?: number;
  cecApprovedCount?: number;
}) {
  const membershipLive = subscriptionsEnabled();

  return (
    <section className="border-t border-slate-200/70 bg-[#0f172a] text-white">
      <div className={`${PUBLIC_PREMIUM_CONTENT_CLASS} grid gap-10 py-16 md:grid-cols-3 md:py-20`}>
        <div className="md:col-span-1">
          <p className="text-[11px] font-medium tracking-[0.22em] text-sky-300/90 uppercase">
            Why browse here
          </p>
          <h2 className="mt-3 font-[family-name:var(--font-display)] text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">
            Every card is a professional skill, not a SKU
          </h2>
          <p className="mt-4 text-[15px] leading-relaxed text-slate-300/90">
            Open a course to see learning outcomes, duration, pricing, and CEC approval only where
            the IICRC has approved that class.
          </p>
        </div>
        <ul className="md:col-span-2 grid gap-4 sm:grid-cols-3">
          <li className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <BookOpen className="h-5 w-5 text-sky-300" aria-hidden />
            <p className="mt-4 text-2xl font-semibold tabular-nums">
              {publishedCount && publishedCount > 0 ? publishedCount : '—'}
            </p>
            <p className="mt-1 text-sm text-slate-400">Published courses</p>
          </li>
          <li className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <Layers className="h-5 w-5 text-sky-300" aria-hidden />
            <p className="mt-4 text-2xl font-semibold tabular-nums">
              {cecApprovedCount && cecApprovedCount > 0 ? cecApprovedCount : '—'}
            </p>
            <p className="mt-1 text-sm text-slate-400">IICRC CEC–approved classes</p>
          </li>
          <li className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <Sparkles className="h-5 w-5 text-sky-300" aria-hidden />
            <p className="mt-4 text-lg font-semibold">Pathways</p>
            <p className="mt-1 text-sm text-slate-400">
              <Link href="/pathways" className="text-sky-200 underline-offset-2 hover:underline">
                Guided order
              </Link>
              {membershipLive ? (
                <>
                  {' '}
                  or{' '}
                  <Link
                    href={YEARLY_MEMBERSHIP_HREF}
                    className="text-sky-200 underline-offset-2 hover:underline"
                  >
                    membership
                  </Link>
                </>
              ) : null}
            </p>
          </li>
        </ul>
      </div>
    </section>
  );
}