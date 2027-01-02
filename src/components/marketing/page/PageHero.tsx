import Image from 'next/image';
import type { ReactNode } from 'react';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { getPageScene, type PageSceneKey } from '@/lib/marketing/page-scenes';

export type HeroStat = { value: string; label: string };

/**
 * The opening of every public page below the landing page: heading, lead and buttons on navy,
 * with a tall photo that runs to the edge of the screen and a second one set into its corner.
 * On a phone the main photo sits above the heading and the second one is left out.
 */
export function PageHero({
  title,
  lead,
  actions,
  stats,
  scene,
  inset,
  compact = false,
  children,
}: {
  title: string;
  lead: ReactNode;
  actions?: ReactNode;
  stats?: readonly HeroStat[];
  scene: PageSceneKey;
  /** Second, smaller photo over the corner of the main one. */
  inset?: PageSceneKey;
  /** Shorter, for policy pages where the text below is what people came for. */
  compact?: boolean;
  children?: ReactNode;
}) {
  const photo = getPageScene(scene);
  const small = inset ? getPageScene(inset) : null;
  return (
    <section className="overflow-hidden bg-[#071426] text-white">
      <div className="relative flex flex-col lg:block">
        <div
          className={`order-2 lg:flex lg:items-center ${PUBLIC_SHELL_INNER_CLASS} ${
            compact ? 'lg:min-h-[24rem]' : 'lg:min-h-[41rem]'
          }`}
        >
          <div className="py-10 lg:w-[47%] lg:py-20">
            <h1
              className={`font-[family-name:var(--font-display)] text-[2.6rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance ${
                title.length > 44 ? 'md:text-[3.5rem]' : 'md:text-[4.25rem]'
              }`}
            >
              {title}
            </h1>
            <div className="mt-6 max-w-xl space-y-4 text-base leading-relaxed text-pretty text-[#c6d5e6] md:text-lg">
              {typeof lead === 'string' ? <p>{lead}</p> : lead}
            </div>
            {actions ? (
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div>
            ) : null}
          </div>
        </div>
        <div className="relative order-1 aspect-[16/11] sm:aspect-[16/9] lg:absolute lg:inset-y-0 lg:right-0 lg:left-[54%] lg:aspect-auto">
          <div className="absolute inset-0 overflow-hidden lg:rounded-bl-[5rem]">
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              priority
              sizes="(min-width: 1024px) 46vw, 100vw"
              className="scene-drift object-cover"
              style={{ objectPosition: photo.focus }}
            />
          </div>
          {small && !compact ? (
            <div className="absolute bottom-12 -left-14 hidden aspect-[4/3] w-[38%] overflow-hidden rounded-[1.75rem] border-8 border-[#071426] lg:block">
              <Image
                src={small.src}
                alt={small.alt}
                fill
                sizes="18vw"
                className="object-cover"
                style={{ objectPosition: small.focus }}
              />
            </div>
          ) : null}
        </div>
      </div>
      {(stats && stats.length > 0) || children ? (
        <div className={`${PUBLIC_SHELL_INNER_CLASS} pb-12 lg:pt-12`}>
          {stats && stats.length > 0 ? (
            <dl className="grid grid-cols-2 gap-8 border-t border-white/15 pt-8 md:auto-cols-fr md:grid-flow-col md:grid-cols-none lg:border-0 lg:pt-0">
              {stats.map((stat) => (
                <div key={stat.label} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1 text-sm text-[#c6d5e6]">{stat.label}</dt>
                  <dd className="font-[family-name:var(--font-display)] text-3xl leading-tight font-semibold tracking-[-0.02em] md:text-4xl">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          {children ? <div className="mt-12">{children}</div> : null}
        </div>
      ) : null}
    </section>
  );
}
