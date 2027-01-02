import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { BUTTON_AMBER, BUTTON_ON_DARK } from '@/components/marketing/buttons';
import { SceneBackdrop } from '@/components/marketing/scene/PageScene';
import type { PageSceneKey } from '@/lib/marketing/page-scenes';

type Action = { label: string; href: string };

/** Closing call to action over a darkened photo that drifts as the page scrolls. */
export function HomeFinalCtaSection({
  title = 'Your next credential can start tonight',
  body = 'Open the catalogue and start a free course now, or follow a structured pathway. No classroom required.',
  scene = 'closing',
  primary = { label: 'Browse the catalogue', href: '/courses' },
  secondary = { label: 'Find my pathway', href: '/pathways' },
}: {
  title?: string;
  body?: string;
  scene?: PageSceneKey;
  primary?: Action;
  secondary?: Action;
}) {
  return (
    <section
      aria-labelledby="home-final-cta-heading"
      className="relative isolate flex min-h-[34rem] items-end overflow-hidden bg-[#071426] py-16 md:min-h-[42rem] md:py-24"
    >
      <SceneBackdrop scene={scene} />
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
          <p className="max-w-md text-base leading-relaxed text-[#dce7f2] md:text-lg">{body}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link href={primary.href} className={BUTTON_AMBER}>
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
