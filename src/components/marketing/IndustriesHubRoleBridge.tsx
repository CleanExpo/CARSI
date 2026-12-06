import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { ROLE_GUIDES_HUB_PATH } from '@/lib/marketing/role-guides-path';
import { authorityForNavItems } from '@/lib/marketing/authority-for-nav';

/** Hub band: industry grid → role guides (job-title intent). */
export function IndustriesHubRoleBridge() {
  return (
    <section className="border-t border-white/[0.08] px-6 py-16" style={{ background: 'rgba(255,255,255,0.02)' }}>
      <div className={`${PUBLIC_SHELL_INNER_CLASS}`}>
        <p className="mb-0 text-xs tracking-wide uppercase" style={{ color: 'rgba(255,255,255,0.35)' }}>
          By job role
        </p>
        <h2 className="mt-3 text-2xl font-bold" style={{ color: 'rgba(255,255,255,0.95)' }}>
          Training guides for the people you hire
        </h2>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.5)' }}>
          Role guides cite Australian sources and link live courses — complementary to sector pages
          above, not a duplicate of them.
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {authorityForNavItems.slice(0, 6).map((item) => (
            <Link
              key={item.slug}
              href={item.href}
              className="group rounded-lg border border-white/[0.08] bg-white/[0.03] p-4 transition hover:border-[#2490ed]/40"
            >
              <p className="text-sm font-semibold text-white/90 group-hover:text-white">
                {item.audience}
              </p>
              <p className="mt-1 line-clamp-2 text-xs text-white/45">{item.summary}</p>
            </Link>
          ))}
        </div>
        <Link
          href={ROLE_GUIDES_HUB_PATH}
          className="mt-8 inline-flex items-center gap-2 text-sm font-semibold"
          style={{ color: '#2490ed' }}
        >
          All role guides
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}