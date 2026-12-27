import type { ReactNode } from 'react';

import {
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_PREMIUM_CONTENT_CLASS,
} from '@/components/landing/public-shell-width';

const glowByTheme = {
  sky: 'bg-[radial-gradient(ellipse_75%_65%_at_18%_-5%,rgba(36,144,237,0.16),transparent_58%)]',
  indigo:
    'bg-[radial-gradient(ellipse_75%_65%_at_82%_-8%,rgba(79,70,229,0.14),transparent_55%)]',
  amber:
    'bg-[radial-gradient(ellipse_70%_60%_at_50%_-10%,rgba(245,158,11,0.14),transparent_58%)]',
  slate:
    'bg-[radial-gradient(ellipse_80%_70%_at_40%_-15%,rgba(15,23,42,0.08),transparent_60%)]',
  emerald:
    'bg-[radial-gradient(ellipse_75%_65%_at_70%_-5%,rgba(16,185,129,0.12),transparent_58%)]',
} as const;

export type PublicMarketingHeroTheme = keyof typeof glowByTheme;

export function PublicMarketingHero({
  eyebrow,
  title,
  lead,
  theme = 'sky',
  actions,
  aside,
  kicker,
  titleId,
  bandClassName = 'border-b border-slate-200/70 bg-white',
}: {
  eyebrow: string;
  title: string;
  lead: string;
  theme?: PublicMarketingHeroTheme;
  actions?: ReactNode;
  aside?: ReactNode;
  kicker?: ReactNode;
  titleId?: string;
  bandClassName?: string;
}) {
  const layout = aside ? 'grid gap-12 lg:grid-cols-[1.1fr_0.9fr] lg:items-center' : undefined;

  return (
    <section className={`relative overflow-hidden ${bandClassName}`}>
      <div className={`pointer-events-none absolute inset-0 ${glowByTheme[theme]}`} aria-hidden />
      <div className={`relative ${PUBLIC_PREMIUM_CONTENT_CLASS} py-16 md:py-24`}>
        <div className={layout}>
          <div>
            {kicker}
            <p className={LANDING_EYEBROW_CLASS}>{eyebrow}</p>
            <h1
              id={titleId}
              tabIndex={titleId ? -1 : undefined}
              className="mt-3 max-w-4xl font-[family-name:var(--font-display)] text-[2.35rem] leading-[1.06] font-semibold tracking-[-0.025em] text-slate-950 md:text-[3.35rem]"
            >
              {title}
            </h1>
            <p className={`mt-5 max-w-2xl text-pretty ${LANDING_LEAD_CLASS} md:text-[17px] md:leading-7`}>
              {lead}
            </p>
            {actions ? <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div> : null}
          </div>
          {aside ? <div className="min-w-0">{aside}</div> : null}
        </div>
      </div>
    </section>
  );
}