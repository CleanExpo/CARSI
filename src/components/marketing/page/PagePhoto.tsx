import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { PageSection, type SectionTone } from '@/components/marketing/page/PageSection';
import { getPageScene, type PageScene, type PageSceneKey } from '@/lib/marketing/page-scenes';

/** One rounded photo. Size it with `className` (an aspect ratio or a height). */
export function ScenePhoto({
  scene,
  className = 'aspect-[4/3]',
  sizes = '(min-width: 1024px) 45vw, 94vw',
}: {
  scene: PageSceneKey;
  className?: string;
  sizes?: string;
}) {
  const photo = getPageScene(scene);
  return (
    <div className={`relative overflow-hidden rounded-[2rem] ${className}`}>
      <Image
        src={photo.src}
        alt={photo.alt}
        fill
        sizes={sizes}
        className="scene-drift object-cover"
        style={{ objectPosition: photo.focus }}
      />
    </div>
  );
}

/** Text beside a tall photo. `side` is where the photo goes on a wide screen. */
export function PhotoSplit({
  scene,
  side = 'right',
  children,
}: {
  scene: PageSceneKey;
  side?: 'left' | 'right';
  children: ReactNode;
}) {
  return (
    <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
      <div className={`lg:self-center ${side === 'left' ? 'lg:order-2' : ''}`}>{children}</div>
      <ScenePhoto
        scene={scene}
        className={`aspect-[4/3] lg:aspect-auto lg:min-h-[34rem] ${side === 'left' ? 'lg:order-1' : ''}`}
      />
    </div>
  );
}

/** A page band that is one {@link PhotoSplit}. */
export function PhotoSection({
  id,
  headingId,
  tone,
  ...split
}: {
  id?: string;
  headingId?: string;
  tone?: SectionTone;
  scene: PageSceneKey;
  side?: 'left' | 'right';
  children: ReactNode;
}) {
  return (
    <PageSection id={id} headingId={headingId} tone={tone}>
      <PhotoSplit {...split} />
    </PageSection>
  );
}

export type PhotoCardItem = { href: string; title: string; body?: string; photo: PageScene };

/**
 * Linked photo cards with the title on the photo. With `lead`, the first card is twice the width
 * on wide screens.
 */
export function PhotoCards({
  items,
  columns = items.length === 4 ? 4 : items.length === 2 ? 2 : 3,
  lead = false,
}: {
  items: readonly PhotoCardItem[];
  columns?: 2 | 3 | 4;
  lead?: boolean;
}) {
  const grid = {
    2: 'sm:grid-cols-2',
    3: 'sm:grid-cols-2 lg:grid-cols-3',
    4: 'sm:grid-cols-2 lg:grid-cols-4',
  }[columns];
  return (
    <ul className={`grid gap-5 ${grid}`}>
      {items.map((item, index) => (
        <li key={item.href + item.title} className={lead && index === 0 ? 'sm:col-span-2' : ''}>
          <Link
            href={item.href}
            className="group relative flex h-full min-h-[22rem] flex-col justify-end overflow-hidden rounded-[1.75rem] bg-[#071426] p-7 text-white focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:ring-offset-2 focus-visible:outline-none"
          >
            <Image
              src={item.photo.src}
              alt=""
              fill
              sizes={
                lead && index === 0
                  ? '(min-width: 1024px) 60vw, 94vw'
                  : '(min-width: 1024px) 30vw, (min-width: 640px) 46vw, 94vw'
              }
              className="object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              style={{ objectPosition: item.photo.focus }}
            />
            <span
              className="absolute inset-0 bg-gradient-to-t from-[#071426] from-10% via-[#071426]/75 via-45% to-transparent to-85%"
              aria-hidden
            />
            <span className="relative flex items-end justify-between gap-4">
              <span className="font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold tracking-[-0.015em] text-balance">
                {item.title}
              </span>
              <ArrowUpRight
                className="h-6 w-6 shrink-0 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1 motion-reduce:transition-none"
                aria-hidden
              />
            </span>
            {item.body ? (
              <span className="relative mt-3 text-[15px] leading-relaxed text-[#dbe6f2]">
                {item.body}
              </span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
