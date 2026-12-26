import { YEARLY_MEMBERSHIP_HREF, YEARLY_MEMBERSHIP_NAV_LABEL } from '@/lib/membership-marketing';
import { carsiCoachingMonthlyPath } from '@/lib/marketing/carsi-coaching-monthly';
import { RESOURCE_CATEGORIES } from '@/lib/resources/categories';

/**
 * Primary public navbar — keep minimal and conversion-focused.
 * Commercial destinations (pricing, coaching) use {@link PUBLIC_TRAINING_MENU}; events and
 * contact stay in the footer.
 */
export const PUBLIC_PRIMARY_NAV = [
  { label: 'Courses', href: '/courses' },
  { label: 'Pathways', href: '/pathways' },
  { label: 'About', href: '/about' },
] as const;

export type PublicPrimaryNavItem = (typeof PUBLIC_PRIMARY_NAV)[number];

/**
 * Single commercial discovery menu (PX-P1-01) — pricing and coaching without extra top-level links.
 * Rendered as a disclosure on desktop and inside the mobile sheet, same pattern as Free Resources.
 */
export const PUBLIC_TRAINING_MENU = {
  label: 'Training & pricing',
  href: '/pricing',
  items: [
    { label: YEARLY_MEMBERSHIP_NAV_LABEL, href: YEARLY_MEMBERSHIP_HREF },
    { label: 'Pricing overview', href: '/pricing' },
    { label: 'Business Coaching', href: carsiCoachingMonthlyPath },
    { label: 'Training costs guide', href: '/restoration-training-cost-australia' },
  ],
} as const;

/**
 * "Free Resources" dropdown. Separate from PUBLIC_PRIMARY_NAV so the flat link list keeps its
 * shape; the header renders this as a disclosure menu on desktop and inside the mobile menu.
 */
export const PUBLIC_RESOURCES_MENU = {
  label: 'Free Resources',
  href: '/resources',
  items: [
    { label: 'All free resources', href: '/resources' },
    ...RESOURCE_CATEGORIES.map((c) => ({ label: c.label, href: `/resources#${c.id}` })),
  ],
} as const;
