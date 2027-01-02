import { LinkRows, PageSection } from '@/components/marketing/page/PageSection';
import { facilityManagementSiteLinks } from '@/lib/marketing/industry-track2';

/** Track 1 site pages a facility manager should open before buying seats. */
export function IndustrySitePathways() {
  return (
    <PageSection
      tone="soft"
      title="The three sites this crew already works"
      lead="Open the technician pages first. Then collect completions and ask CARSI about team seats."
      size="md"
    >
      <LinkRows
        items={facilityManagementSiteLinks.map((item) => ({
          href: item.href,
          title: item.label,
          body: item.detail,
        }))}
      />
    </PageSection>
  );
}
