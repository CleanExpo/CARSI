import Link from 'next/link';

import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import {
  PageSection,
  PANEL_BODY,
  PANEL_LINK,
  PANEL_SOFT,
  PANEL_TITLE,
} from '@/components/marketing/page/PageSection';
import { PlatformPageHeroFromSurface } from '@/components/marketing/platform/PlatformPagePattern';
import { authorityForNavItems } from '@/lib/marketing/authority-for-nav';
import { ROLE_GUIDES_HUB_PATH } from '@/lib/marketing/role-guides-path';

export function RoleGuidesHubHero() {
  return (
    <PlatformPageHeroFromSurface
      current={ROLE_GUIDES_HUB_PATH}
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
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {authorityForNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.slug} href={item.href} className={`${PANEL_SOFT} ${PANEL_LINK}`}>
              <Icon className="h-6 w-6 text-[#146fc2]" aria-hidden />
              <h3 className={`mt-10 ${PANEL_TITLE} group-hover:text-[#0f5fa8]`}>{item.audience}</h3>
              <p className={`mt-3 ${PANEL_BODY}`}>{item.summary}</p>
            </Link>
          );
        })}
      </div>
    </PageSection>
  );
}
