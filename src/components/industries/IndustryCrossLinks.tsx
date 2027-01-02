import { PhotoCards } from '@/components/marketing/page/PagePhoto';
import { PageSection } from '@/components/marketing/page/PageSection';
import {
  featuredIndustryLinks,
  type FeaturedIndustrySlug,
} from '@/lib/marketing/industry-page-data';
import { sceneForHref } from '@/lib/marketing/page-scenes';

interface IndustryCrossLinksProps {
  currentSlug: FeaturedIndustrySlug;
}

export function IndustryCrossLinks({ currentSlug }: IndustryCrossLinksProps) {
  return (
    <PageSection
      tone="soft"
      title="Other industries"
      lead="Move between sectors and keep the same CARSI course record, dashboard and verified completions."
    >
      <PhotoCards
        items={featuredIndustryLinks
          .filter((item) => item.slug !== currentSlug)
          .map((item) => ({
            href: item.href,
            title: item.label,
            body: item.detail,
            photo: sceneForHref(item.href),
          }))}
      />
    </PageSection>
  );
}
