import type { ReactNode } from 'react';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';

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
      <header className="bg-[#071426] text-white">
        <div className={`${PUBLIC_SHELL_INNER_CLASS} pt-14 pb-14 md:pt-20 md:pb-20`}>
          <p className="text-sm font-semibold text-[#7cc4ff]">{eyebrow}</p>
          <h1 className="mt-4 max-w-4xl font-[family-name:var(--font-display)] text-[2.5rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance md:text-[4.2rem]">
            {title}
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#c6d5e6] md:text-lg">
            {lead}
          </p>
          <p className="mt-5 text-sm text-[#c6d5e6]">{byline}</p>
        </div>
      </header>
      <div className={`${PUBLIC_SHELL_INNER_CLASS} py-10 md:py-14`}>{children}</div>
    </article>
  );
}

export function EvidenceSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="mt-14 max-w-3xl first:mt-0">
      <h2 className="font-[family-name:var(--font-display)] text-3xl leading-tight font-semibold tracking-[-0.02em] text-slate-950 md:text-4xl">
        {heading}
      </h2>
      <div className="mt-4 space-y-4 text-base leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}
