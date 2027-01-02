import Link from 'next/link';
import type { ReactNode } from 'react';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { PageHero } from '@/components/marketing/page/PageHero';
import type { PageSceneKey } from '@/lib/marketing/page-scenes';

export const marketingLegalH2 =
  'font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold tracking-[-0.015em] text-slate-950 md:text-[1.75rem]';
export const marketingLegalH3 = 'pt-2 text-lg font-semibold text-slate-950';
export const marketingTextStrong = 'font-semibold text-slate-950';
export const marketingLink =
  'font-semibold text-[#146fc2] underline underline-offset-4 hover:text-[#0f5fa8]';

const PAGES = [
  { href: '/support', label: 'Support' },
  { href: '/refund-policy', label: 'Refund Policy' },
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/terms', label: 'Terms of Service' },
  { href: '/contact', label: 'Contact' },
] as const;

/** Layout for Support, Refund Policy, Privacy Policy and Terms of Service. */
export function LegalDocumentShell({
  title,
  updated,
  scene = 'renewal',
  children,
}: {
  title: string;
  updated: string;
  scene?: PageSceneKey;
  children: ReactNode;
}) {
  return (
    <>
      <PageHero title={title} lead={`Last updated: ${updated}`} scene={scene} compact />
      <div className="bg-white py-14 md:py-24">
        <div
          className={`${PUBLIC_SHELL_INNER_CLASS} grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.6fr)] lg:gap-20`}
        >
          <nav aria-label="Help and policies" className="lg:sticky lg:top-28 lg:self-start">
            <ul className="flex flex-wrap gap-x-6 border-b border-slate-200 pb-4 lg:block lg:border-0 lg:pb-0">
              {PAGES.map((page) => {
                const current = page.label === title;
                return (
                  <li key={page.href}>
                    <Link
                      href={page.href}
                      aria-current={current ? 'page' : undefined}
                      className={`inline-flex min-h-11 items-center text-base transition-colors hover:text-[#146fc2] ${
                        current ? 'font-semibold text-[#146fc2]' : 'text-slate-600'
                      }`}
                    >
                      {page.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <article className="max-w-3xl space-y-12 text-base leading-[1.75] text-slate-700 md:text-[17px] [&_section]:space-y-4">
            {children}
          </article>
        </div>
      </div>
    </>
  );
}
