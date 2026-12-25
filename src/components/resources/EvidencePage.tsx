import type { ReactNode } from 'react';

import {
  LANDING_DISPLAY_H2_CLASS,
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';

export const EVIDENCE_LINK_CLASS = 'font-semibold text-[#146fc2] underline underline-offset-4';

/** Shared frame for the evidence checklist and the article that introduces it. */
export function EvidencePage({
  eyebrow,
  title,
  lead,
  byline,
  children,
}: {
  eyebrow: string;
  title: string;
  lead: string;
  byline: string;
  children: ReactNode;
}) {
  return (
    <article className="bg-white">
      <header className="border-b border-slate-200/70">
        <div className={`${PUBLIC_SHELL_INNER_CLASS} py-12 md:py-16`}>
          <p className={LANDING_EYEBROW_CLASS}>{eyebrow}</p>
          <h1 className={`${LANDING_DISPLAY_H2_CLASS} mt-4 max-w-3xl`}>{title}</h1>
          <p className={`${LANDING_LEAD_CLASS} mt-5 max-w-3xl`}>{lead}</p>
          <p className="mt-5 text-sm text-slate-600">{byline}</p>
        </div>
      </header>
      <div className={`${PUBLIC_SHELL_INNER_CLASS} py-10 md:py-14`}>{children}</div>
    </article>
  );
}

export function EvidenceSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="mt-10 max-w-3xl">
      <h2 className="font-display text-2xl font-semibold text-slate-900">{heading}</h2>
      <div className="mt-4 space-y-4 text-base leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}
