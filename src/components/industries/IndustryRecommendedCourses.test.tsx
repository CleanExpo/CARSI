import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const courses = [
  {
    id: 'c1',
    slug: 'water-damage-restoration-fundamentals',
    title: 'Water Damage Restoration — Essentials',
    short_description: 'Respond to water losses with a documented drying plan.',
    price_aud: 99,
    is_free: false,
    discipline: 'WRT',
    thumbnail_url: null,
  },
];

const loaders = vi.hoisted(() => ({
  bySlugs: vi.fn(),
  byTopics: vi.fn(),
}));

vi.mock('@/lib/server/industry-courses', () => ({
  getIndustryCoursesBySlugs: loaders.bySlugs,
  getIndustryCoursesFromDb: loaders.byTopics,
}));
vi.mock('@/components/industries/IndustryCourseSection', () => ({
  IndustryCourseSection: () => null,
}));
vi.mock('@/lib/env/public-url', () => ({
  getPublicSiteUrl: () => 'https://carsi.com.au',
}));

import { IndustryRecommendedCourses } from './IndustryRecommendedCourses';

type ItemList = {
  '@context'?: string;
  '@type': string;
  numberOfItems: number;
  itemListElement: { '@type': string; position: number; item: Record<string, unknown> }[];
};

function jsonLd(html: string): ItemList[] {
  return [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) =>
    JSON.parse(m[1])
  );
}

describe('IndustryRecommendedCourses structured data', () => {
  it('emits the listed courses as an ItemList tagged with the industry', async () => {
    loaders.byTopics.mockResolvedValueOnce(courses);
    const html = renderToStaticMarkup(
      await IndustryRecommendedCourses({
        industryName: 'Mining Industry',
        disciplineList: 'Water damage',
        disciplines: ['WRT'],
      })
    );
    const [list] = jsonLd(html);
    expect(list['@type']).toBe('ItemList');
    expect(list.itemListElement[0].item).toMatchObject({
      '@type': 'Course',
      url: 'https://carsi.com.au/courses/water-damage-restoration-fundamentals',
      audience: { audienceType: 'Mining Industry' },
    });
  });

  it('emits no structured data when no courses load', async () => {
    loaders.bySlugs.mockResolvedValueOnce([]);
    const html = renderToStaticMarkup(
      await IndustryRecommendedCourses({
        industryName: 'Healthcare Industry',
        disciplineList: 'Mould remediation',
        courseSlugs: ['missing-course'],
      })
    );
    expect(jsonLd(html)).toEqual([]);
  });
});
