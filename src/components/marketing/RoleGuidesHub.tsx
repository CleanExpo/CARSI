import Link from 'next/link';

import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { PhotoCards } from '@/components/marketing/page/PagePhoto';
import { PageSection } from '@/components/marketing/page/PageSection';
import { PlatformPageHeroFromSurface } from '@/components/marketing/platform/PlatformPagePattern';
import { authorityForNavItems } from '@/lib/marketing/authority-for-nav';
import { getPageScene, roleGuideSceneKey } from '@/lib/marketing/page-scenes';
import { ROLE_GUIDES_HUB_PATH } from '@/lib/marketing/role-guides-path';

export function RoleGuidesHubHero() {
  return (
    <PlatformPageHeroFromSurface
      current={ROLE_GUIDES_HUB_PATH}
      scene="supervisor"
      inset="clinic"
      actions={
        <>
          <Link href="#role-guides-audiences" className={BUTTON_WHITE}>
            Choose a role
          </Link>
          <Link href="/courses" className={BUTTON_ON_DARK}>
            Browse courses
          </Link>
        </>
      }
    />
  );
}

export function RoleGuidesHubGrid() {
  return (
    <PageSection
      id="role-guides-audiences"
      title="Pick the job title you hire for"
      lead="Each guide links live courses, cites Australian primary sources, and states what CARSI does and does not claim for that role."
    >
      <PhotoCards
        items={authorityForNavItems.map((item) => ({
          href: item.href,
          title: item.audience,
          body: item.summary,
          photo: getPageScene(roleGuideSceneKey(item.slug)),
        }))}
      />
    </PageSection>
  );
}
