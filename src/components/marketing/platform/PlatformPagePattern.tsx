import Link from 'next/link';
import type { ReactNode } from 'react';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { BUTTON_BLUE, BUTTON_OUTLINE } from '@/components/marketing/buttons';
import { PageHero, type HeroStat } from '@/components/marketing/page/PageHero';
import { PhotoCards, PhotoSplit } from '@/components/marketing/page/PagePhoto';
import {
  PageSection,
  SectionHead,
  type SectionTone,
} from '@/components/marketing/page/PageSection';
import { PLATFORM_NAV, PlatformNav } from '@/components/marketing/PlatformNav';
import { sceneForHref, type PageSceneKey } from '@/lib/marketing/page-scenes';
import { platformRelatedLinks } from '@/lib/marketing/platform-related-links';
import { platformSurfaceByHref } from '@/lib/marketing/platform-surface';

/** Hero and sibling tabs for a page listed in `platform-surface.ts`. */
export function PlatformPageHeroFromSurface({
  current,
  title,
  actions,
  stats,
  scene,
  inset,
}: {
  current: string;
  scene: PageSceneKey;
  inset?: PageSceneKey;
  /** Replaces the headline from `platform-surface.ts`. */
  title?: string;
  actions?: ReactNode;
  stats?: readonly HeroStat[];
}) {
  const surface = platformSurfaceByHref(current);
  if (!surface) {
    throw new Error(`platform-surface: missing entry for ${current}`);
  }
  return (
    <>
      <PageHero
        title={title ?? surface.headline}
        lead={surface.lead}
        actions={actions}
        stats={stats}
        scene={scene}
        inset={inset}
      />
      {PLATFORM_NAV.some((item) => item.href === current) ? (
        <PlatformNav current={current} />
      ) : null}
    </>
  );
}

export function PlatformPageSection({
  id,
  title,
  lead,
  tone = 'white',
  layout = 'stack',
  scene,
  photoSide,
  children,
}: {
  id: string;
  title: string;
  lead?: string;
  tone?: SectionTone;
  /** `split` puts the heading on the left and the content on the right. */
  layout?: 'stack' | 'split';
  /** Sets the heading and content beside a tall photo. Takes the place of `layout`. */
  scene?: PageSceneKey;
  photoSide?: 'left' | 'right';
  children?: ReactNode;
}) {
  if (scene) {
    return (
      <PageSection headingId={id} tone={tone}>
        <PhotoSplit scene={scene} side={photoSide}>
          <SectionHead id={id} title={title} size="md" />
          {lead ? (
            <p className="mt-5 text-base leading-relaxed text-slate-600 md:text-lg">{lead}</p>
          ) : null}
          <div className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">{children}</div>
        </PhotoSplit>
      </PageSection>
    );
  }
  if (layout === 'split') {
    return (
      <PageSection headingId={id} tone={tone}>
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-20">
          <div>
            <SectionHead id={id} title={title} size="md" />
            {lead ? (
              <p className="mt-5 text-base leading-relaxed text-slate-600 md:text-lg">{lead}</p>
            ) : null}
          </div>
          <div className="text-base leading-relaxed text-slate-600 md:text-lg">{children}</div>
        </div>
      </PageSection>
    );
  }
  return (
    <PageSection headingId={id} tone={tone} title={title} lead={lead} size="md">
      {children}
    </PageSection>
  );
}

export function PlatformMidCtaBanner({
  title,
  lead,
  primaryHref,
  primaryLabel,
  secondaryHref,
  secondaryLabel,
}: {
  title: string;
  lead: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}) {
  return (
    <section className="bg-[#e6f0fb] py-16 md:py-20">
      <div
        className={`${PUBLIC_SHELL_INNER_CLASS} flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between`}
      >
        <div className="max-w-2xl">
          <SectionHead title={title} size="md" />
          <p className="mt-4 text-base leading-relaxed text-slate-700 md:text-lg">{lead}</p>
        </div>
        <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
          <Link href={primaryHref} className={BUTTON_BLUE}>
            {primaryLabel}
          </Link>
          {secondaryHref && secondaryLabel ? (
            <Link href={secondaryHref} className={BUTTON_OUTLINE}>
              {secondaryLabel}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/** Three onward links chosen for this page in `platform-related-links.ts`. */
export function PlatformContextualNext({ current }: { current: string }) {
  const links = platformRelatedLinks(current);
  if (links.length === 0) return null;

  return (
    <PageSection tone="soft" title="Where to go next">
      <PhotoCards
        items={links.map((item) => ({
          href: item.href,
          title: item.label,
          body: item.detail,
          photo: sceneForHref(item.href),
        }))}
      />
    </PageSection>
  );
}
