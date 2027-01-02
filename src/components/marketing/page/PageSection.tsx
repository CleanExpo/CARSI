import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { DISPLAY_XL } from '@/components/marketing/buttons';

export type SectionTone = 'white' | 'soft' | 'blue';

const TONE: Record<SectionTone, string> = {
  white: 'bg-white',
  soft: 'bg-[#f1f5fa]',
  blue: 'bg-[#e6f0fb]',
};

/** Panels. Use PANEL_SOFT on a white section and PANEL_WHITE on a tinted one. */
export const PANEL_SOFT = 'rounded-[1.75rem] bg-[#f1f5fa] p-7 md:p-8';
export const PANEL_WHITE = 'rounded-[1.75rem] bg-white p-7 md:p-8';
export const PANEL_LINK =
  'group flex h-full flex-col transition-colors hover:bg-[#dcebfb] focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none';
export const PANEL_TITLE =
  'font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold tracking-[-0.015em] text-balance text-slate-950';
export const PANEL_BODY = 'text-[15px] leading-relaxed text-slate-600';

const H2_MD =
  'font-[family-name:var(--font-display)] text-[2rem] leading-[1.08] font-semibold tracking-[-0.025em] text-balance md:text-[2.9rem]';

/** Section heading with its lead beside it on wide screens. */
export function SectionHead({
  id,
  title,
  lead,
  size = 'xl',
}: {
  id?: string;
  title: ReactNode;
  lead?: ReactNode;
  /** `md` for long headings and for the smaller block inside a split layout. */
  size?: 'xl' | 'md';
}) {
  const h2 = (
    <h2 id={id} className={`text-slate-950 ${size === 'xl' ? DISPLAY_XL : H2_MD}`}>
      {title}
    </h2>
  );
  if (!lead) return h2;
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
      {h2}
      <div className="space-y-4 text-base leading-relaxed text-pretty text-slate-600 md:text-lg">
        {typeof lead === 'string' ? <p>{lead}</p> : lead}
      </div>
    </div>
  );
}

/** One band of a public page. */
export function PageSection({
  id,
  headingId,
  tone = 'white',
  title,
  lead,
  size,
  children,
}: {
  id?: string;
  headingId?: string;
  tone?: SectionTone;
  title?: ReactNode;
  lead?: ReactNode;
  size?: 'xl' | 'md';
  children?: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={`scroll-mt-24 py-20 md:py-28 ${TONE[tone]}`}
    >
      <div className={PUBLIC_SHELL_INNER_CLASS}>
        {title ? <SectionHead id={headingId} title={title} lead={lead} size={size} /> : null}
        {children ? <div className={title ? 'mt-12 md:mt-16' : undefined}>{children}</div> : null}
      </div>
    </section>
  );
}

/** Full-width list of onward links: title, one line, arrow. */
export function LinkRows({
  items,
}: {
  items: readonly { href: string; title: string; body: string }[];
}) {
  return (
    <ul className="border-t border-slate-300">
      {items.map((item) => (
        <li key={item.href + item.title} className="border-b border-slate-300">
          <Link
            href={item.href}
            className="group grid gap-1 py-6 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-10 md:py-8"
          >
            <span className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950 transition-colors group-hover:text-[#146fc2] md:text-3xl">
              {item.title}
            </span>
            <span className={PANEL_BODY}>{item.body}</span>
            <ArrowUpRight
              className="hidden h-7 w-7 text-slate-500 transition group-hover:text-[#146fc2] md:block"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
