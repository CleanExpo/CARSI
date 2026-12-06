import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import {
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { BreadcrumbSchema } from '@/components/seo/JsonLd';
import { roleGuideForIndustry, roleGuideHref } from '@/lib/marketing/industry-role-bridge';

type IndustryDiscoveryFooterProps = {
  industrySlug: string;
  industryName: string;
};

/**
 * Standard discovery band: breadcrumbs (JSON-LD), hub back-link, role guide + training paths.
 */
export function IndustryDiscoveryFooter({
  industrySlug,
  industryName,
}: IndustryDiscoveryFooterProps) {
  const roleBridge = roleGuideForIndustry(industrySlug);
  const guideHref = roleGuideHref(industrySlug);

  const breadcrumbs = [
    { name: 'Home', url: '/' },
    { name: 'Industries', url: '/industries' },
    { name: industryName, url: `/industries/${industrySlug}` },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <section className="border-t border-slate-200/80 bg-[#fafbfc] py-12 md:py-16">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <nav aria-label="Breadcrumb" className="mb-8 text-sm text-slate-500">
            <ol className="flex flex-wrap items-center gap-1">
              <li>
                <Link href="/" className="hover:text-[#146fc2]">
                  Home
                </Link>
              </li>
              <li aria-hidden className="text-slate-300">
                /
              </li>
              <li>
                <Link href="/industries" className="hover:text-[#146fc2]">
                  Industries
                </Link>
              </li>
              <li aria-hidden className="text-slate-300">
                /
              </li>
              <li className="font-medium text-slate-800">{industryName}</li>
            </ol>
          </nav>

          <p className={LANDING_EYEBROW_CLASS}>Continue your journey</p>
          <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-950">
            From sector context to training
          </h2>
          <p className={`mt-3 max-w-2xl ${LANDING_LEAD_CLASS}`}>
            Move from this industry page to role-specific guides, guided pathways, or the full course
            catalogue — without losing your place in CARSI.
          </p>

          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {guideHref && roleBridge ? (
              <li>
                <Link
                  href={guideHref}
                  className="group flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-[#2490ed]/40"
                >
                  <p className="text-[10px] font-semibold tracking-[0.14em] text-[#146fc2] uppercase">
                    Role guide
                  </p>
                  <p className="mt-2 font-semibold text-slate-950 group-hover:text-[#146fc2]">
                    {roleBridge.roleLabel}
                  </p>
                  <p className="mt-2 flex-1 text-sm text-slate-600">
                    Hiring or working in this role? Start here for sources and live courses.
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#146fc2]">
                    Open guide
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </span>
                </Link>
              </li>
            ) : null}
            <li>
              <Link
                href="/pathways"
                className="group flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-[#2490ed]/40"
              >
                <p className="text-[10px] font-semibold tracking-[0.14em] text-[#146fc2] uppercase">
                  Pathways
                </p>
                <p className="mt-2 font-semibold text-slate-950 group-hover:text-[#146fc2]">
                  Guided course sequences
                </p>
                <p className="mt-2 flex-1 text-sm text-slate-600">
                  See how restoration courses stack for career progression in this sector.
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#146fc2]">
                  View pathways
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </span>
              </Link>
            </li>
            <li>
              <Link
                href="/courses"
                className="group flex h-full flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm transition hover:border-[#2490ed]/40"
              >
                <p className="text-[10px] font-semibold tracking-[0.14em] text-[#146fc2] uppercase">
                  Catalogue
                </p>
                <p className="mt-2 font-semibold text-slate-950 group-hover:text-[#146fc2]">
                  Browse all courses
                </p>
                <p className="mt-2 flex-1 text-sm text-slate-600">
                  Enrol in a live course with verifiable credentials when you are ready.
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[#146fc2]">
                  Open catalogue
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </span>
              </Link>
            </li>
          </ul>
        </div>
      </section>
    </>
  );
}