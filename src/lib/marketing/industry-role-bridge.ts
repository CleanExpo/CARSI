import { roleGuidePagePath } from '@/lib/marketing/role-guides-path';

/**
 * Curated bridges between sector pages and role guides — distinct search intents, no merges.
 */
export type IndustryRoleBridge = {
  industrySlug: string;
  roleGuideSlug: string;
  roleLabel: string;
};

export const industryRoleBridges: IndustryRoleBridge[] = [
  { industrySlug: 'healthcare', roleGuideSlug: 'healthcare-facilities', roleLabel: 'Healthcare facilities' },
  { industrySlug: 'aged-care', roleGuideSlug: 'healthcare-facilities', roleLabel: 'Healthcare facilities' },
  { industrySlug: 'facility-management', roleGuideSlug: 'facility-managers', roleLabel: 'Facility managers' },
  { industrySlug: 'insurance', roleGuideSlug: 'insurance-claims-staff', roleLabel: 'Insurance claims staff' },
  { industrySlug: 'commercial-cleaning', roleGuideSlug: 'commercial-cleaning-contractors', roleLabel: 'Cleaning contractors' },
  { industrySlug: 'strata', roleGuideSlug: 'property-and-strata-managers', roleLabel: 'Property & strata managers' },
  { industrySlug: 'property-management', roleGuideSlug: 'property-and-strata-managers', roleLabel: 'Property & strata managers' },
  { industrySlug: 'real-estate', roleGuideSlug: 'property-and-strata-managers', roleLabel: 'Property & strata managers' },
  { industrySlug: 'construction', roleGuideSlug: 'nsw-builders', roleLabel: 'NSW builders' },
];

export function roleGuideForIndustry(slug: string): IndustryRoleBridge | undefined {
  return industryRoleBridges.find((b) => b.industrySlug === slug);
}

export function roleGuideHref(slug: string): string | undefined {
  const bridge = roleGuideForIndustry(slug);
  return bridge ? roleGuidePagePath(bridge.roleGuideSlug) : undefined;
}

export function industriesForRoleGuide(roleGuideSlug: string): IndustryRoleBridge[] {
  return industryRoleBridges.filter((b) => b.roleGuideSlug === roleGuideSlug);
}