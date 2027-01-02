import Image from 'next/image';
import type { ReactNode } from 'react';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { getPageScene, type PageSceneKey } from '@/lib/marketing/page-scenes';

export type HeroStat = { value: string; label: string };

/**
 * The opening of every public page below the landing page: navy ground, one large heading, the
 * lead beside it, and any buttons under the lead. `scene` adds a single wide photo and is for
 * pages where the workplace itself is the subject (the industry pages).
 */
export function PageHero({
  title,
  lead,
  actions,
  stats,
  scene,
  children,
}: {
  title: string;
  lead: ReactNode;
  actions?: ReactNode;
  stats?: readonly HeroStat[];
  scene?: PageSceneKey;
  children?: ReactNode;
}) {
  const photo = scene ? getPageScene(scene) : null;
  return (
    <section className="bg-[#071426] text-white">
      <div className={`${PUBLIC_SHELL_INNER_CLASS} pt-14 pb-16 md:pt-20 md:pb-24`}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
          <h1 className="font-[family-name:var(--font-display)] text-[2.6rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance md:text-[4.5rem]">
            {title}
          </h1>
          <div>
            <div className="space-y-4 text-base leading-relaxed text-pretty text-[#c6d5e6] md:text-lg">
              {typeof lead === 'string' ? <p>{lead}</p> : lead}
            </div>
            {actions ? (
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{actions}</div>
            ) : null}
          </div>
        </div>
        {stats && stats.length > 0 ? (
          <dl className="mt-12 grid grid-cols-2 gap-x-8 gap-y-8 border-t border-white/15 pt-8 md:mt-16 md:grid-cols-4">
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
        {children ? <div className="mt-12 md:mt-16">{children}</div> : null}
        {photo ? (
          <div className="relative mt-12 aspect-[4/3] overflow-hidden rounded-[2rem] sm:aspect-[16/9] md:mt-16 lg:aspect-[21/8]">
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              priority
              sizes="(min-width: 1280px) 85vw, 94vw"
              className="object-cover"
              style={{ objectPosition: photo.focus }}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
