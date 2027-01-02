import { ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { getPageScene, type PageSceneKey } from '@/lib/marketing/page-scenes';

type Action = { label: string; href: string };

/** Closing call to action on the brand blue. `scene` adds a photo that fills the right-hand side. */
export function HomeFinalCtaSection({
  title = 'Your next credential can start tonight',
  body = 'Open the catalogue and start a free course now, or follow a structured pathway. No classroom required.',
  primary = { label: 'Browse the catalogue', href: '/courses' },
  secondary = { label: 'Find my pathway', href: '/pathways' },
  scene,
}: {
  title?: string;
  body?: string;
  primary?: Action;
  secondary?: Action;
  scene?: PageSceneKey;
}) {
  const photo = scene ? getPageScene(scene) : null;
  const actions = (
    <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
      <Link href={primary.href} className={BUTTON_WHITE}>
        {primary.label}
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
      <Link href={secondary.href} className={BUTTON_ON_DARK}>
        {secondary.label}
      </Link>
    </div>
  );

  if (photo) {
    return (
      <section
        aria-labelledby="home-final-cta-heading"
        className="relative overflow-hidden bg-[#146fc2]"
      >
        <div className="relative aspect-[16/10] overflow-hidden lg:absolute lg:inset-y-0 lg:right-0 lg:left-[54%] lg:aspect-auto lg:rounded-tl-[5rem]">
          <Image
            src={photo.src}
            alt={photo.alt}
            fill
            sizes="(min-width: 1024px) 46vw, 100vw"
            className="scene-drift object-cover"
            style={{ objectPosition: photo.focus }}
          />
        </div>
        <div className={`lg:flex lg:min-h-[36rem] lg:items-center ${PUBLIC_SHELL_INNER_CLASS}`}>
          <div className="py-14 lg:w-[46%] lg:py-20">
            <h2
              id="home-final-cta-heading"
              className="font-[family-name:var(--font-display)] text-[2.5rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance text-white md:text-[4rem]"
            >
              {title}
            </h2>
            <p className="mt-6 max-w-md text-base leading-relaxed text-white md:text-lg">{body}</p>
            {actions}
          </div>
        </div>
      </section>
    );
  }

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
          {actions}
        </div>
      </div>
    </section>
  );
}
