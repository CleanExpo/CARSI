import { Database, Landmark, Truck, UtensilsCrossed, type LucideIcon } from 'lucide-react';

/**
 * Industry pages indexed in the sitemap but omitted from the main {@link industryHubCards} grid
 * to keep the hub scannable — surfaced under "Specialist sectors" on /industries.
 */
export type IndustrySupplementalCard = {
  slug: string;
  label: string;
  description: string;
  Icon: LucideIcon;
  color: string;
};

export const industryHubSupplementalCards: IndustrySupplementalCard[] = [
  {
    slug: 'data-centres',
    label: 'Data centres',
    description: 'Cooling failures, suppression events and uptime-critical drying',
    Icon: Database,
    color: '#6A1B9A',
  },
  {
    slug: 'food-processing',
    label: 'Food processing',
    description: 'Plants, cold rooms and hygiene-sensitive recovery',
    Icon: UtensilsCrossed,
    color: '#c62828',
  },
  {
    slug: 'museums-cultural',
    label: 'Museums & cultural',
    description: 'Collections, heritage buildings and controlled environments',
    Icon: Landmark,
    color: '#5d4037',
  },
  {
    slug: 'transport-logistics',
    label: 'Transport & logistics',
    description: 'Warehouses, depots and distribution facilities',
    Icon: Truck,
    color: '#1565c0',
  },
];

export const industrySupplementalSlugs = new Set(
  industryHubSupplementalCards.map((c) => c.slug)
);