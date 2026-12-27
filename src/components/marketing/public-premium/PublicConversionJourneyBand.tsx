import Link from 'next/link';
import { ArrowRight, GraduationCap, Route, Sparkles } from 'lucide-react';

import { YEARLY_MEMBERSHIP_HREF } from '@/lib/membership-marketing';
import { PUBLIC_PREMIUM_CONTENT_CLASS } from '@/components/landing/public-shell-width';
import { subscriptionsEnabled } from '@/lib/server/subscriptions-flag';

export function PublicConversionJourneyBand({
  headline = 'Ready to train with CARSI?',
  subline = 'Explore the catalogue, follow a pathway, or unlock every published course with yearly membership.',
}: {
  headline?: string;
  subline?: string;
}) {
  const membershipLive = subscriptionsEnabled();

  return (
    <section className="border-t border-slate-200/70 bg-gradient-to-b from-[#0f172a] via-[#152238] to-[#0d1524] py-16 md:py-20">
      <div className={`${PUBLIC_PREMIUM_CONTENT_CLASS}`}>
        <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-center">
          <div>
            <p className="text-[11px] font-medium tracking-[0.24em] text-sky-300/90 uppercase">
              Next step
            </p>
            <h2 className="mt-3 font-[family-name:var(--font-display)] text-[1.85rem] leading-tight font-semibold tracking-[-0.02em] text-white md:text-[2.35rem]">
              {headline}
            </h2>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-slate-300/90">{subline}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {(
              [
                {
                  href: '/courses',
                  label: 'Browse courses',
                  detail: 'Catalogue & enrol',
                  icon: GraduationCap,
                },
                {
                  href: '/pathways',
                  label: 'Find a pathway',
                  detail: 'Guided sequences',
                  icon: Route,
                },
                membershipLive
                  ? {
                      href: YEARLY_MEMBERSHIP_HREF,
                      label: 'Yearly membership',
                      detail: 'All published courses',
                      icon: Sparkles,
                    }
                  : {
                      href: '/pricing',
                      label: 'See pricing',
                      detail: 'Per-course & teams',
                      icon: Sparkles,
                    },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="group flex h-full flex-col rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-sky-400/35 hover:bg-white/[0.07]"
                  >
                    <Icon className="h-5 w-5 text-sky-300" aria-hidden />
                    <span className="mt-4 text-[15px] font-semibold text-white">{item.label}</span>
                    <span className="mt-1 text-[13px] text-slate-400">{item.detail}</span>
                    <span className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-sky-200">
                      Open
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
}