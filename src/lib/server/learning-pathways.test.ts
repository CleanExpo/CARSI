import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  pathways: [] as Array<{
    id: string;
    title: string;
    iicrcDiscipline: string | null;
    orderIndex: number;
    courses: Array<{
      orderIndex: number;
      course: { slug: string; title: string; isPublished: boolean; status: string };
    }>;
  }>,
}));

vi.mock('@/lib/prisma', () => ({
  prisma: {
    lmsLearningPathway: {
      findMany: vi.fn(async () => state.pathways),
    },
  },
}));

import { resolveDbPathwayNext } from '@/lib/server/learning-pathways';

describe('resolveDbPathwayNext', () => {
  beforeEach(() => {
    state.pathways = [];
  });

  it('returns the next unpublished-enrolled course in a matching pathway', async () => {
    state.pathways = [
      {
        id: 'p1',
        title: 'Water restoration pathway',
        iicrcDiscipline: 'WRT',
        orderIndex: 0,
        courses: [
          {
            orderIndex: 0,
            course: {
              slug: 'water-damage-restoration-fundamentals',
              title: 'Water fundamentals',
              isPublished: true,
              status: 'published',
            },
          },
          {
            orderIndex: 1,
            course: {
              slug: 'mould-advanced',
              title: 'Applied microbial',
              isPublished: true,
              status: 'published',
            },
          },
        ],
      },
    ];

    const step = await resolveDbPathwayNext({
      completedSlugs: new Set(['water-damage-restoration-fundamentals']),
      enrolledSlugs: new Set(['water-damage-restoration-fundamentals']),
      completedDisciplines: ['WRT'],
    });

    expect(step?.slug).toBe('mould-advanced');
    expect(step?.reason).toMatch(/pathway/i);
    expect(step?.source).toBe('database');
  });

  // `status` is the canonical publication flag (#137); the legacy `isPublished` column drifts.
  it.each([
    ['skips a draft course whose legacy flag still says published', 'draft', true, null],
    ['offers a published course whose legacy flag says unpublished', 'published', false, 'next'],
    ['reads status without regard to case', 'Published', false, 'next'],
  ])('%s', async (_label, status, isPublished, expected) => {
    state.pathways = [
      {
        id: 'p1',
        title: 'Water restoration pathway',
        iicrcDiscipline: 'WRT',
        orderIndex: 0,
        courses: [
          {
            orderIndex: 0,
            course: { slug: 'done', title: 'Done', isPublished: true, status: 'published' },
          },
          { orderIndex: 1, course: { slug: 'next', title: 'Next', isPublished, status } },
        ],
      },
    ];

    const step = await resolveDbPathwayNext({
      completedSlugs: new Set(['done']),
      enrolledSlugs: new Set(['done']),
      completedDisciplines: ['WRT'],
    });

    expect(step?.slug ?? null).toBe(expected);
  });
});
