import type { ReactNode } from 'react';

import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { COMMUNITY_NAV } from '@/components/marketing/hub/community-nav';
import { PageHero, type HeroStat } from '@/components/marketing/page/PageHero';
import { PhotoCards } from '@/components/marketing/page/PagePhoto';
import { PageSection, PANEL_LINK, PANEL_WHITE } from '@/components/marketing/page/PageSection';
import { SectionNav } from '@/components/marketing/page/SectionNav';
import { sceneForHref, type PageSceneKey } from '@/lib/marketing/page-scenes';

/** A linked card on the tinted content band. */
export const COMMUNITY_CARD_CLASS = `${PANEL_WHITE} ${PANEL_LINK}`;

/** Layout shared by News, Jobs, Research, YouTube, Ideas and Submit. */
export function CommunityHubShell({
  current,
  title,
  description,
  actions,
  stats,
  scene,
  inset,
  children,
}: {
  current: (typeof COMMUNITY_NAV)[number]['href'];
  title: string;
  description: string;
  actions?: ReactNode;
  /** Real figures only. Leave out when there is nothing to count. */
  stats?: readonly HeroStat[];
  scene: PageSceneKey;
  inset: PageSceneKey;
  children: ReactNode;
}) {
  const at = COMMUNITY_NAV.findIndex((item) => item.href === current);
  const siblings = [1, 2, 3].map((step) => COMMUNITY_NAV[(at + step) % COMMUNITY_NAV.length]);
  return (
    <>
      <PageHero
        title={title}
        lead={description}
        actions={actions}
        stats={stats}
        scene={scene}
        inset={inset}
      />
      <SectionNav items={COMMUNITY_NAV} current={current} label="Community and resources" />
      <PageSection tone="soft">{children}</PageSection>
      <PageSection title="More for the trade">
        <PhotoCards
          items={siblings.map((item) => ({
            href: item.href,
            title: item.label,
            photo: sceneForHref(item.href),
          }))}
        />
      </PageSection>
      <HomeFinalCtaSection scene="drying-office" />
    </>
  );
}
