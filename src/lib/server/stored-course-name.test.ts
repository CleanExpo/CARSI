/**
 * Stored course text can still carry a retired CARSI name (GP-886). Every shared reader that feeds
 * a public page, a search feed or the assistant must hand out the current name.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { lmsCourse, lmsLesson } = vi.hoisted(() => ({
  lmsCourse: { findMany: vi.fn(), findFirst: vi.fn() },
  lmsLesson: { findFirst: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: { lmsCourse, lmsLesson } }));
vi.mock('next/cache', () => ({ unstable_cache: (fn: () => unknown) => fn }));
vi.mock('@/lib/server/course-prerequisites', () => ({
  listCoursePrerequisiteLinks: vi.fn().mockResolvedValue([]),
}));

import { CARSI_ENTITY } from '@/lib/seo/carsi-entity';
import {
  getAssistantCourseContextText,
  getAssistantPageFocusContext,
} from '@/lib/server/ai-assistant-context';
import { filterCourses } from '@/lib/server/frontdesk/tools/find-courses';
import { getIndustryCoursesBySlugs } from '@/lib/server/industry-courses';
import {
  getDashboardCourseListItemsFromDatabase,
  getPublishedCourseDetailBySlugFromDatabase,
  getPublishedCourseListItemsFromDatabase,
} from '@/lib/server/public-courses-list';

// Joined so identity-wording.test.ts does not read this fixture as live copy.
const RETIRED = ['Centre for Applied', 'Restoration and Specialist Industries'].join(' ');
const OLD = `By CARSI — the ${RETIRED}.`;

const lesson = {
  id: 'l1',
  title: 'Lesson',
  contentType: 'text',
  isPreview: true,
  durationMinutes: 5,
  contentBody: OLD,
};
const row = {
  id: 'c1',
  slug: 'test-course',
  title: 'Test course',
  shortDescription: OLD,
  description: OLD,
  priceAud: 29,
  isFree: false,
  status: 'published',
  iicrcDiscipline: null,
  thumbnailUrl: null,
  level: null,
  category: 'Carpet Cleaning',
  tags: [],
  meta: {},
  cecHours: null,
  durationHours: null,
  updatedAt: new Date('2026-12-01T00:00:00Z'),
  instructor: null,
  _count: { modules: 1 },
  modules: [{ id: 'm1', title: 'Module', lessons: [lesson], _count: { lessons: 1 } }],
};

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'mocked');
  lmsCourse.findMany.mockResolvedValue([row]);
  lmsCourse.findFirst.mockResolvedValue(row);
  lmsLesson.findFirst.mockResolvedValue(lesson);
});
afterEach(() => vi.unstubAllEnvs());

describe('stored course text carries the current CARSI name', () => {
  it.each<[string, number, () => unknown]>([
    ['public list', 1, () => getPublishedCourseListItemsFromDatabase()],
    [
      'dashboard list',
      1,
      () => getDashboardCourseListItemsFromDatabase({ role: 'admin', status: 'published' }),
    ],
    [
      'course page: both descriptions and the preview lesson',
      3,
      () => getPublishedCourseDetailBySlugFromDatabase('test-course'),
    ],
    ['industry pages', 1, () => getIndustryCoursesBySlugs(['test-course'])],
    ['assistant catalogue', 1, () => getAssistantCourseContextText()],
    ['assistant page focus', 2, () => getAssistantPageFocusContext('test-course', undefined)],
    ['assistant course search', 1, () => filterCourses([row], 'carpet')],
  ])('%s', async (_name, times, read) => {
    const out = JSON.stringify(await read());
    expect(out).not.toContain('Centre for Applied');
    expect(out.split(CARSI_ENTITY.longName)).toHaveLength(times + 1);
  });
});
