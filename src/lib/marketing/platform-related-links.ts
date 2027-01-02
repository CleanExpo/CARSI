import { authorityPath } from '@/lib/marketing/authority';
import { ROLE_GUIDES_HUB_PATH } from '@/lib/marketing/role-guides-path';
import { startSmartBasePath } from '@/lib/marketing/start-smart';

export type PlatformRelatedLink = {
  href: string;
  label: string;
  detail: string;
};

/** Three contextual next steps per platform page — not a duplicate 8-up grid. */
export const PLATFORM_RELATED_BY_HREF: Record<string, PlatformRelatedLink[]> = {
  '/registrant-hub': [
    {
      href: '/iicrc-cec-courses',
      label: 'Approved CEC courses',
      detail: 'Courses with a current IICRC CEC approval',
    },
    {
      href: '/calendar',
      label: 'Industry calendar',
      detail: 'Courses and events across Australia',
    },
    {
      href: '/restoration-training-cost-australia',
      label: 'Training costs',
      detail: 'Certification cost beside CEC renewal',
    },
  ],
  '/restoration-training-cost-australia': [
    { href: '/courses', label: 'Course catalogue', detail: 'Browse published courses' },
    { href: '/pricing', label: 'Membership tiers', detail: 'Compare access options in one place' },
    {
      href: startSmartBasePath,
      label: 'Start Smart',
      detail: 'Budget training before you buy gear',
    },
  ],
  '/ccw-training': [
    {
      href: '/workshops/carpet-cleaning',
      label: 'CARSI Workshop',
      detail: 'Two days hands-on on the tools',
    },
    {
      href: '/ccw-training/partner-demo',
      label: 'Partner demo',
      detail: 'Ten-minute walkthrough, including the marketing pack',
    },
    {
      href: '/events/ccw-roadshow',
      label: 'Business Growth Days',
      detail: 'Live events when scheduled',
    },
    {
      href: '/restoration-training-cost-australia',
      label: 'Training costs',
      detail: 'Separate coaching from course spend',
    },
  ],
  '/workshops/carpet-cleaning': [
    {
      href: '/ccw-training',
      label: 'Business Coaching',
      detail: 'Monthly owner plan after the workshop',
    },
    { href: '/courses', label: 'Online courses', detail: 'Keep learning between deliveries' },
    {
      href: startSmartBasePath,
      label: 'Start Smart',
      detail: 'Equipment and chemistry before quoting',
    },
  ],
  [startSmartBasePath]: [
    { href: '/courses', label: 'CARSI courses', detail: 'Turn readiness into credentials' },
    {
      href: '/restoration-training-cost-australia',
      label: 'Training costs',
      detail: 'Price with sources, not guesswork',
    },
    {
      href: authorityPath,
      label: 'Authority Hub',
      detail: 'Facts about CARSI and where they come from',
    },
  ],
  [authorityPath]: [
    {
      href: ROLE_GUIDES_HUB_PATH,
      label: 'Role guides',
      detail: 'Courses and sources for each job title',
    },
    { href: '/research', label: 'Research library', detail: 'Published articles and case notes' },
    { href: '/submit', label: 'Submit evidence', detail: 'Field notes and corrections' },
  ],
  [ROLE_GUIDES_HUB_PATH]: [
    {
      href: authorityPath,
      label: 'Authority Hub',
      detail: 'Facts about CARSI you can check and cite',
    },
    { href: '/courses', label: 'Live courses', detail: 'What each guide links to today' },
    {
      href: '/industries',
      label: 'Industries hub',
      detail: 'Training by the kind of site you work',
    },
  ],
  '/testimonials': [
    { href: '/courses', label: 'Start learning', detail: 'Same platform these teams used' },
    { href: '/pricing', label: 'Pricing', detail: 'Per-course and membership options' },
    { href: '/podcast', label: 'Podcast directory', detail: 'Industry voices CARSI curates' },
  ],
  '/podcast': [
    { href: '/courses', label: 'CARSI training', detail: 'Courses operators mention on shows' },
    {
      href: authorityPath,
      label: 'Authority Hub',
      detail: 'Facts about CARSI you can check and cite',
    },
    { href: '/contact', label: 'List your show', detail: 'Free directory for AU pros' },
  ],
};

export function platformRelatedLinks(href: string): PlatformRelatedLink[] {
  return PLATFORM_RELATED_BY_HREF[href] ?? [];
}
