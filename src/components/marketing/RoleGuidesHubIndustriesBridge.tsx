import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import {
  LANDING_DISPLAY_H2_CLASS,
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { industryHubCards } from '@/lib/marketing/industry-hub';
import { industriesForRoleGuide } from '@/lib/marketing/industry-role-bridge';

/**
 * Shown on each role guide via AuthorityPage when sectors exist — hub uses the full grid.
 */
export function RoleGuidesHubIndustriesBridge() {
  return (
    <section className="border-t border-slate-200/80 bg-white py-16 md:py-20">
      <div className={PUBLIC_SHELL_INNER_CLASS}>
        <p className={LANDING_EYEBROW_CLASS}>By industry sector</p>
        <h2 className={`mt-3 ${LANDING_DISPLAY_H2_CLASS}`}>
          Training context for your sites and portfolios
        </h2>
        <p className={`mt-4 max-w-2xl ${LANDING_LEAD_CLASS}`}>
          Sector pages explain damage types, compliance pressures, and course mixes — use them
          alongside role guides when you are scoping teams across buildings or contracts.
        </p>
        <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {industryHubCards.slice(0, 9).map((card) => (
            <Link
              key={card.slug}
              href={`/industries/${card.slug}`}
              className="group rounded-xl border border-slate-200/80 bg-[#fafbfc] p-4 transition hover:border-[#2490ed]/40"
            >
              <p className="text-sm font-semibold text-slate-950 group-hover:text-[#146fc2]">
                {card.label}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-slate-600">{card.description}</p>
            </Link>
          ))}
        </div>
        <Link
          href="/industries"
          className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-[#146fc2]"
        >
          All industry sectors
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

/** Role guide detail: linked sector chips for a single guide slug. */
export function RoleGuideIndustryLinks({ roleGuideSlug }: { roleGuideSlug: string }) {
  const links = industriesForRoleGuide(roleGuideSlug);
  if (links.length === 0) return null;
  return (
    <div className="mt-6 flex flex-wrap gap-2">
      {links.map((bridge) => (
        <Link
          key={bridge.industrySlug}
          href={`/industries/${bridge.industrySlug}`}
          className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-[#2490ed]/50 hover:text-[#146fc2]"
        >
          {industryHubCards.find((c) => c.slug === bridge.industrySlug)?.label ?? bridge.industrySlug}
        </Link>
      ))}
    </div>
  );
}