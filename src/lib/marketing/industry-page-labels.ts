import { industryHubCards } from '@/lib/marketing/industry-hub';
import { industryHubSupplementalCards } from '@/lib/marketing/industry-hub-supplemental';

const fromHub = Object.fromEntries(industryHubCards.map((c) => [c.slug, c.label]));
const fromSupplemental = Object.fromEntries(
  industryHubSupplementalCards.map((c) => [c.slug, c.label])
);

/** Breadcrumb / discovery labels for every `/industries/<slug>` page. */
export const industryPageLabels: Record<string, string> = {
  ...fromHub,
  ...fromSupplemental,
};

export function industryPageLabel(slug: string): string {
  return industryPageLabels[slug] ?? slug.replace(/-/g, ' ');
}