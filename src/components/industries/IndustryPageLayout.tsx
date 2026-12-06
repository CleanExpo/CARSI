import type { ReactNode } from 'react';

import { IndustryDiscoveryFooter } from '@/components/industries/IndustryDiscoveryFooter';
import { industryPageLabel } from '@/lib/marketing/industry-page-labels';

interface IndustryPageLayoutProps {
  children: ReactNode;
  /** When set, appends standard discovery band (breadcrumbs + role guide / pathways / courses). */
  slug?: string;
}

/** Full-bleed industry page. Sections own their own homepage bands. */
export function IndustryPageLayout({ children, slug }: IndustryPageLayoutProps) {
  return (
    <>
      {children}
      {slug ? (
        <IndustryDiscoveryFooter industrySlug={slug} industryName={industryPageLabel(slug)} />
      ) : null}
    </>
  );
}
