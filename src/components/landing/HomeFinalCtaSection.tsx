import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';

type Action = { label: string; href: string };

/** Closing call to action on the brand blue. */
export function HomeFinalCtaSection({
  title = 'Your next credential can start tonight',
  body = 'Open the catalogue and start a free course now, or follow a structured pathway. No classroom required.',
  primary = { label: 'Browse the catalogue', href: '/courses' },
  secondary = { label: 'Find my pathway', href: '/pathways' },
}: {
  title?: string;
  body?: string;
  primary?: Action;
  secondary?: Action;
}) {
  return (
    <section aria-labelledby="home-final-cta-heading" className="bg-[#146fc2] py-20 md:py-28">
      <div
        className={`relative grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-20 ${PUBLIC_SHELL_INNER_CLASS}`}
      >
        <h2
          id="home-final-cta-heading"
          className="font-[family-name:var(--font-display)] text-[2.7rem] leading-[1] font-semibold tracking-[-0.035em] text-balance text-white md:text-[5.2rem]"
        >
          {title}
        </h2>
        <div>
          <p className="max-w-md text-base leading-relaxed text-white md:text-lg">{body}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link href={primary.href} className={BUTTON_WHITE}>
              {primary.label}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href={secondary.href} className={BUTTON_ON_DARK}>
              {secondary.label}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
