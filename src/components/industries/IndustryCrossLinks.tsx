import { LinkRows, PageSection } from '@/components/marketing/page/PageSection';
import {
  featuredIndustryLinks,
  type FeaturedIndustrySlug,
} from '@/lib/marketing/industry-page-data';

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
      <LinkRows
        items={featuredIndustryLinks
          .filter((item) => item.slug !== currentSlug)
          .map((item) => ({ href: item.href, title: item.label, body: item.detail }))}
      />
    </PageSection>
  );
}
