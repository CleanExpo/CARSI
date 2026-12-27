import { getBackendOrigin, getPublicSiteUrl } from '@/lib/env/public-url';
import { authorityPath } from '@/lib/marketing/authority';
import { publishableAuthorityPaths } from '@/lib/server/authority-page-data';
import { ccwRoadshowPath } from '@/lib/marketing/ccw-roadshow';
import { ROLE_GUIDES_HUB_PATH } from '@/lib/marketing/role-guides-path';
import { startSmartBasePath, startSmartPages } from '@/lib/marketing/start-smart';
import { courseEnrolPath } from '@/lib/seo/enrol-links';
import { hasPublicCoursePage } from '@/lib/seo/public-course-page';
import { isBuildPhase } from '@/lib/server/build-phase';
import { getProfessionalDirectoryStatus } from '@/lib/server/professional-directory';
import { getPublishedCourseSlugsFromDatabase } from '@/lib/server/public-courses-list';
import { MetadataRoute } from 'next';

// ISR: regenerate every 5 minutes instead of on every crawl (issue #129). Build-safe
// because getCourses/getPathways short-circuit during the build phase.
export const revalidate = 300;

const baseUrl = getPublicSiteUrl();

// Stable lastmod for static pages: evaluated once per server lifetime (≈ deploy
// time) instead of `new Date()` per request. Emitting request-time "now" on every
// crawl makes Google distrust and ignore lastmod entirely — a stable, deploy-
// pinned date is honest and usable. Content-backed routes below still use their
// own `updated_at`.
const STATIC_LASTMOD = new Date();

// Static pages with their priorities and change frequencies
const staticPages = [
  { path: '/', priority: 1.0, changeFreq: 'weekly' as const },
  { path: '/courses', priority: 0.9, changeFreq: 'daily' as const },
  { path: '/iicrc-cec-courses', priority: 0.85, changeFreq: 'weekly' as const },
  { path: '/iicrc-cec-hours-online-australia', priority: 0.85, changeFreq: 'weekly' as const },
  { path: '/membership/enrol', priority: 0.8, changeFreq: 'monthly' as const },
  { path: '/mcp-server', priority: 0.4, changeFreq: 'monthly' as const },
  { path: '/developers', priority: 0.4, changeFreq: 'monthly' as const },
  { path: '/registrant-hub', priority: 0.85, changeFreq: 'monthly' as const },
  { path: '/avian-influenza-readiness', priority: 0.92, changeFreq: 'daily' as const },
  { path: '/pathway', priority: 0.8, changeFreq: 'weekly' as const },
  { path: '/pathways', priority: 0.8, changeFreq: 'weekly' as const },
  { path: '/industries', priority: 0.8, changeFreq: 'monthly' as const },
  { path: '/ccw-training', priority: 0.82, changeFreq: 'weekly' as const },
  { path: '/workshops/carpet-cleaning', priority: 0.72, changeFreq: 'monthly' as const },
  { path: '/ccw-truckmount-operations', priority: 0.78, changeFreq: 'weekly' as const },
  { path: '/calendar', priority: 0.7, changeFreq: 'weekly' as const },
  { path: '/research', priority: 0.72, changeFreq: 'weekly' as const },
  { path: '/resources', priority: 0.7, changeFreq: 'weekly' as const },
  { path: '/resources/restoration-evidence-checklist', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/resources/the-record-nobody-calls-a-report', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/news', priority: 0.68, changeFreq: 'weekly' as const },
  { path: '/jobs', priority: 0.66, changeFreq: 'weekly' as const },
  { path: '/jobs/submit', priority: 0.5, changeFreq: 'monthly' as const },
  { path: '/podcast', priority: 0.64, changeFreq: 'weekly' as const },
  { path: '/youtube', priority: 0.64, changeFreq: 'weekly' as const },
  { path: '/ideas', priority: 0.62, changeFreq: 'monthly' as const },
  { path: '/submit', priority: 0.58, changeFreq: 'monthly' as const },
  { path: '/membership', priority: 0.75, changeFreq: 'monthly' as const },
  { path: '/about', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/contact', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/testimonials', priority: 0.5, changeFreq: 'monthly' as const },
  { path: '/case-studies/ccw', priority: 0.55, changeFreq: 'monthly' as const },
  { path: '/pricing', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/programs/owner-circle', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/tools', priority: 0.55, changeFreq: 'monthly' as const },
  { path: '/restoration-training-cost-australia', priority: 0.65, changeFreq: 'monthly' as const },
  { path: '/privacy', priority: 0.25, changeFreq: 'yearly' as const },
  { path: '/terms', priority: 0.25, changeFreq: 'yearly' as const },
  { path: '/refund-policy', priority: 0.35, changeFreq: 'yearly' as const },
  { path: '/review-policy', priority: 0.3, changeFreq: 'yearly' as const },
  { path: '/support', priority: 0.4, changeFreq: 'monthly' as const },
  { path: authorityPath, priority: 0.82, changeFreq: 'weekly' as const },
  { path: ROLE_GUIDES_HUB_PATH, priority: 0.74, changeFreq: 'weekly' as const },
  { path: ccwRoadshowPath, priority: 0.9, changeFreq: 'daily' as const },
  { path: '/ccw-melbourne', priority: 0.85, changeFreq: 'daily' as const },
  { path: '/ccw-sydney', priority: 0.85, changeFreq: 'daily' as const },
  { path: '/ccw-brisbane', priority: 0.85, changeFreq: 'daily' as const },
  { path: startSmartBasePath, priority: 0.85, changeFreq: 'weekly' as const },
  ...startSmartPages.map((page) => ({
    path: `${startSmartBasePath}/${page.slug}`,
    priority: 0.78,
    changeFreq: 'weekly' as const,
  })),
  // Industry sub-pages
  { path: '/industries/aged-care', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/facility-management', priority: 0.72, changeFreq: 'monthly' as const },
  { path: '/industries/childcare', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/healthcare', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/construction', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/property-management', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/government-defence', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/commercial-cleaning', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/mining', priority: 0.7, changeFreq: 'monthly' as const },
  // Tier 1 expansion industries
  { path: '/industries/plumbing-trades', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/ndis-disability', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/gyms-fitness', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/real-estate', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/emergency-management', priority: 0.7, changeFreq: 'monthly' as const },
  { path: '/industries/caravan-parks', priority: 0.7, changeFreq: 'monthly' as const },
  // Tier 2 industries
  { path: '/industries/data-centres', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/industries/education', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/industries/food-processing', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/industries/hospitality', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/industries/insurance', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/industries/museums-cultural', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/industries/retail', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/industries/strata', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/industries/transport-logistics', priority: 0.6, changeFreq: 'monthly' as const },
  { path: '/submit/podcast', priority: 0.45, changeFreq: 'monthly' as const },
  { path: '/submit/youtube_channel', priority: 0.45, changeFreq: 'monthly' as const },
  { path: '/submit/professional', priority: 0.45, changeFreq: 'monthly' as const },
  { path: '/submit/event', priority: 0.45, changeFreq: 'monthly' as const },
  { path: '/submit/job', priority: 0.45, changeFreq: 'monthly' as const },
  { path: '/submit/article', priority: 0.45, changeFreq: 'monthly' as const },
  { path: '/submit/case_study', priority: 0.45, changeFreq: 'monthly' as const },
  { path: '/submit/news_source', priority: 0.45, changeFreq: 'monthly' as const },
];

async function getCourses(): Promise<
  { slug: string; updated_at?: string; category?: string | null }[]
> {
  if (isBuildPhase()) return [];
  const backendUrl = getBackendOrigin();
  try {
    const res = await fetch(`${backendUrl}/api/lms/courses?limit=500`, {
      next: { revalidate: 3600 }, // Revalidate hourly
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.items ?? [];
  } catch {
    return [];
  }
}

async function getPathways(): Promise<{ slug: string; updated_at?: string }[]> {
  if (isBuildPhase()) return [];
  const backendUrl = getBackendOrigin();
  try {
    const res = await fetch(`${backendUrl}/api/lms/pathways`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.items ?? data ?? [];
  } catch {
    return [];
  }
}

// Listed only when the page is indexable: it serves a noindex "coming soon" gate until the
// directory is live AND has verified listings (the same status its metadata reads).
const professionalDirectoryPage = {
  path: '/professional-directory',
  priority: 0.72,
  changeFreq: 'weekly' as const,
};

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const directory = await getProfessionalDirectoryStatus();
  const basePages = directory.live ? [...staticPages, professionalDirectoryPage] : staticPages;
  // Published LMS catalogue (empty when the database is unavailable).
  const dbCourses = await getPublishedCourseSlugsFromDatabase();
  // /for/* authority pages are listed only when publishable, decided by the same per-bundle
  // course read the page and its metadata use (GP-695), never a newest-N catalogue window.
  const pages = [
    ...basePages,
    ...(await publishableAuthorityPaths()).map((path) => ({
      path,
      priority: 0.6,
      changeFreq: 'monthly' as const,
    })),
  ];

  // Static pages
  const staticEntries: MetadataRoute.Sitemap = pages.map((page) => ({
    url: `${baseUrl}${page.path}`,
    lastModified: STATIC_LASTMOD,
    changeFrequency: page.changeFreq,
    priority: page.priority,
  }));

  // Dynamic course pages — published LMS catalogue, then remote API fallback
  // Only courses whose public page renders: onboarding courses redirect to the dashboard.
  const courses = (dbCourses.length > 0 ? dbCourses : await getCourses()).filter(
    hasPublicCoursePage
  );
  const courseEntries: MetadataRoute.Sitemap = courses.flatMap((course) => {
    const lastModified =
      'updated_at' in course && course.updated_at ? new Date(course.updated_at) : STATIC_LASTMOD;
    return [
      {
        url: `${baseUrl}/courses/${course.slug}`,
        lastModified,
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      },
      {
        url: `${baseUrl}${courseEnrolPath(course.slug)}`,
        lastModified,
        changeFrequency: 'weekly' as const,
        priority: 0.6,
      },
    ];
  });

  // Dynamic pathway pages
  const pathways = await getPathways();
  const pathwayEntries: MetadataRoute.Sitemap = pathways.map((pathway) => ({
    url: `${baseUrl}/pathways/${pathway.slug}`,
    lastModified: pathway.updated_at ? new Date(pathway.updated_at) : STATIC_LASTMOD,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  return [...staticEntries, ...courseEntries, ...pathwayEntries];
}
