import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import Page from '../../../app/(public)/pathway/page';
import { courseSlugs } from './pathway-planner';

const { query, planner, subscriptionsEnabled } = vi.hoisted(() => ({
  query: vi.fn(),
  subscriptionsEnabled: vi.fn(() => false),
  planner: vi.fn((_props: unknown) => null),
}));
vi.mock('@/lib/prisma', () => ({ prisma: { lmsCourse: { findMany: query } } }));
vi.mock('../../../app/(public)/pathway/PathwayPlanner', () => ({ PathwayPlanner: planner }));
vi.mock('@/lib/server/subscriptions-flag', () => ({ subscriptionsEnabled }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it('selects only matching published courses, independent of stale legacy flags', async () => {
  vi.stubEnv('DATABASE_URL', 'mock');
  const rows = ['published', 'draft', 'archived', 'PUBLISHED', 'published'].map((status, i) => ({
    status,
    slug: i === 4 ? 'unrelated' : courseSlugs[i],
    isPublished: i === 1,
    title: 'Study ' + i,
  }));
  query.mockImplementation(({ where, take }) =>
    rows
      .filter(
        (row) =>
          where.slug.in.includes(row.slug) &&
          (!where.status || row.status.toLowerCase() === where.status.equals)
      )
      .slice(0, take)
      .map(({ slug, title }) => ({ slug, title }))
  );
  renderToStaticMarkup(await Page());
  expect(query).toHaveBeenCalledWith({
    where: { status: { equals: 'published', mode: 'insensitive' }, slug: { in: courseSlugs } },
    take: courseSlugs.length,
    select: { slug: true, title: true, category: true },
  });
  expect(planner.mock.calls[0]?.[0]).toEqual({
    enabled: false,
    courses: [
      { slug: courseSlugs[0], title: 'Study 0' },
      { slug: courseSlugs[3], title: 'Study 3' },
    ],
  });
});
it.each(['absent', 'unavailable'])(
  'keeps the exercise usable when the catalogue is %s',
  async (state) => {
    vi.stubEnv('DATABASE_URL', state === 'absent' ? '' : 'mock');
    query.mockRejectedValue(new Error('catalogue unavailable'));
    renderToStaticMarkup(await Page());
    expect(query).toHaveBeenCalledTimes(state === 'absent' ? 0 : 1);
    expect(planner.mock.calls[0]?.[0]).toEqual({ enabled: false, courses: [] });
  }
);

it('omits onboarding redirects and strips category before sending courses to the learner', async () => {
  vi.stubEnv('DATABASE_URL', 'mock');
  query.mockResolvedValue([
    { slug: courseSlugs[0], category: 'CARSI Maintenance Company Onboarding', title: 'Private' },
    { slug: courseSlugs[1], category: 'Restoration', title: 'Public' },
  ]);
  renderToStaticMarkup(await Page());
  expect(planner.mock.calls[0]?.[0]).toEqual({
    enabled: false,
    courses: [{ slug: courseSlugs[1], title: 'Public' }],
  });
});

it('forwards enabled membership to the planner even without a catalogue', async () => {
  vi.stubEnv('DATABASE_URL', '');
  subscriptionsEnabled.mockReturnValueOnce(true);
  renderToStaticMarkup(await Page());
  expect(planner.mock.calls[0]?.[0]).toEqual({ enabled: true, courses: [] });
});
