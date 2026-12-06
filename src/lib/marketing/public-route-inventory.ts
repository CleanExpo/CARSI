/**
 * Public marketing route families — derived from app/(public) route files and app/page.tsx.
 * Used for UX audit coverage reporting (not a sitemap duplicate).
 */

export type PublicRouteFamily =
  | 'homepage'
  | 'courses'
  | 'pathways'
  | 'industries'
  | 'role-guides'
  | 'ccw'
  | 'events'
  | 'legal-trust'
  | 'marketing-hub'
  | 'calendar'
  | 'jobs'
  | 'research'
  | 'submit'
  | 'verify'
  | 'designations'
  | 'interactive'
  | 'start-smart';

export type PublicRouteFamilyMeta = {
  id: PublicRouteFamily;
  label: string;
  /** Static `page.tsx` files in repo (excludes dynamic `[slug]` expansions). */
  staticPageFiles: number;
  dynamicPatterns: string[];
  primaryTemplate: string;
};

/** Counts from repo inventory 2026-12-02 (automated `find app -name page.tsx`). */
export const PUBLIC_ROUTE_FAMILIES: PublicRouteFamilyMeta[] = [
  {
    id: 'homepage',
    label: 'Homepage',
    staticPageFiles: 1,
    dynamicPatterns: [],
    primaryTemplate: 'app/page.tsx + landing sections',
  },
  {
    id: 'courses',
    label: 'Course catalogue & detail',
    staticPageFiles: 4,
    dynamicPatterns: ['/courses/[slug]', 'payment-success', 'interactive pilot'],
    primaryTemplate: 'CoursePublicDetail, courses/page.tsx',
  },
  {
    id: 'pathways',
    label: 'Pathways',
    staticPageFiles: 2,
    dynamicPatterns: ['/pathways/[slug]'],
    primaryTemplate: 'pathways hub + pathway detail',
  },
  {
    id: 'industries',
    label: 'Industry solutions',
    staticPageFiles: 25,
    dynamicPatterns: [],
    primaryTemplate: 'IndustryPageLayout (Track 1/2)',
  },
  {
    id: 'role-guides',
    label: 'Role guides',
    staticPageFiles: 7,
    dynamicPatterns: [],
    primaryTemplate: 'AuthorityPage / AuthorityPageView',
  },
  {
    id: 'ccw',
    label: 'CCW training & cities',
    staticPageFiles: 7,
    dynamicPatterns: [],
    primaryTemplate: 'ccw-training + city landings',
  },
  {
    id: 'events',
    label: 'Events',
    staticPageFiles: 3,
    dynamicPatterns: [],
    primaryTemplate: 'ccw-roadshow funnel',
  },
  {
    id: 'legal-trust',
    label: 'Legal & trust',
    staticPageFiles: 8,
    dynamicPatterns: [],
    primaryTemplate: 'editorial / policy pages',
  },
  {
    id: 'marketing-hub',
    label: 'Authority, resources, media',
    staticPageFiles: 21,
    dynamicPatterns: [],
    primaryTemplate: 'mixed marketing templates',
  },
  {
    id: 'calendar',
    label: 'Calendar',
    staticPageFiles: 2,
    dynamicPatterns: ['/calendar/[id]'],
    primaryTemplate: 'calendar list + event detail',
  },
  {
    id: 'jobs',
    label: 'Jobs board',
    staticPageFiles: 3,
    dynamicPatterns: ['/jobs/[id]'],
    primaryTemplate: 'jobs list + detail',
  },
  {
    id: 'research',
    label: 'Research',
    staticPageFiles: 2,
    dynamicPatterns: ['/research/[slug]'],
    primaryTemplate: 'research hub + article',
  },
  {
    id: 'submit',
    label: 'Community submit',
    staticPageFiles: 3,
    dynamicPatterns: ['/submit/[type]', '/submit/[type]/success'],
    primaryTemplate: 'submit flows',
  },
  {
    id: 'verify',
    label: 'Verify credentials',
    staticPageFiles: 3,
    dynamicPatterns: ['/credentials/[credentialId]'],
    primaryTemplate: 'verify / credential public views',
  },
  {
    id: 'designations',
    label: 'Designations',
    staticPageFiles: 2,
    dynamicPatterns: ['/designations/[slug]'],
    primaryTemplate: 'designation registry pages',
  },
  {
    id: 'interactive',
    label: 'Interactive learning hub',
    staticPageFiles: 2,
    dynamicPatterns: ['/interactive-learning/[experienceId]'],
    primaryTemplate: 'InteractiveLearningHubView',
  },
  {
    id: 'start-smart',
    label: 'Start carpet cleaning business',
    staticPageFiles: 2,
    dynamicPatterns: ['/start-carpet-cleaning-business/[slug]'],
    primaryTemplate: 'start-smart pages',
  },
];

export const PUBLIC_STATIC_ROUTE_FILE_COUNT = PUBLIC_ROUTE_FAMILIES.reduce(
  (n, f) => n + f.staticPageFiles,
  0
);

/** Whole-app `page.tsx` count (public + auth + dashboard + admin + coaching). */
export const SITE_TOTAL_PAGE_FILE_COUNT = 182;

export const NON_PUBLIC_PAGE_FILE_COUNT =
  SITE_TOTAL_PAGE_FILE_COUNT - PUBLIC_STATIC_ROUTE_FILE_COUNT;
