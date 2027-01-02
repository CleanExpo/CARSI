import type { ReactNode } from 'react';

import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { COMMUNITY_NAV } from '@/components/marketing/hub/community-nav';
import { PageHero, type HeroStat } from '@/components/marketing/page/PageHero';
import { PageSection, PANEL_LINK, PANEL_WHITE } from '@/components/marketing/page/PageSection';
import { SectionNav } from '@/components/marketing/page/SectionNav';

/** A linked card on the tinted content band. */
export const COMMUNITY_CARD_CLASS = `${PANEL_WHITE} ${PANEL_LINK}`;

/** Layout shared by News, Jobs, Research, YouTube, Ideas and Submit. */
export function CommunityHubShell({
  current,
  title,
  description,
  actions,
  stats,
  children,
}: {
  current: (typeof COMMUNITY_NAV)[number]['href'];
  title: string;
  description: string;
  actions?: ReactNode;
  /** Real figures only. Leave out when there is nothing to count. */
  stats?: readonly HeroStat[];
  children: ReactNode;
}) {
  return (
    <>
      <PageHero title={title} lead={description} actions={actions} stats={stats} />
      <SectionNav items={COMMUNITY_NAV} current={current} label="Community and resources" />
      <PageSection tone="soft">{children}</PageSection>
      <HomeFinalCtaSection />
    </>
  );
}
