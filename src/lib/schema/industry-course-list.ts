/**
 * lib/schema/industry-course-list.ts
 * schema.org ItemList of the courses an industry page recommends. Each entry is the same
 * Course object the course pages use (buildCourseSchema), plus `audience` naming the
 * industry, so search and answer engines can match a course to the industries it serves.
 *
 * The list is exactly the courses the page shows: nothing is added that the page does not
 * already render, and an empty page emits no list.
 */

import { buildCourseSchema } from './course';
import type { SchemaObject } from './shared';

export interface IndustryCourseListCourse {
  slug: string;
  title: string;
  short_description: string | null;
  price_aud: number;
  is_free: boolean;
  thumbnail_url: string | null;
}

export interface IndustryCourseListInput {
  /** The industry as the page names it, e.g. "Mining Industry". */
  industryName: string;
  /** Absolute public site origin, e.g. https://carsi.com.au */
  siteUrl: string;
  courses: readonly IndustryCourseListCourse[];
}

export function buildIndustryCourseListSchema({
  industryName,
  siteUrl,
  courses,
}: IndustryCourseListInput): SchemaObject | null {
  if (courses.length === 0) return null;
  const origin = siteUrl.replace(/\/+$/, '');

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `CARSI courses for ${industryName}`,
    numberOfItems: courses.length,
    itemListElement: courses.map((c, i) => {
      const { '@context': _context, ...course } = buildCourseSchema({
        name: c.title,
        description: c.short_description?.trim() || c.title,
        url: `${origin}/courses/${c.slug}`,
        image:
          c.thumbnail_url && /^https?:\/\//.test(c.thumbnail_url) ? c.thumbnail_url : undefined,
        priceAud: c.price_aud,
        isFree: c.is_free,
      });
      return {
        '@type': 'ListItem',
        position: i + 1,
        item: { ...course, audience: { '@type': 'Audience', audienceType: industryName } },
      };
    }),
  };
}
