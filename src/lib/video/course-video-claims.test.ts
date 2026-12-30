import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { findFirst, findMany } = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { lmsCourse: { findFirst, findMany } } }));
vi.mock('@/lib/server/course-prerequisites', () => ({ listCoursePrerequisiteLinks: async () => [] }));
vi.mock('@/lib/server/course-reviews', () => ({ getAggregateRating: async () => null }));

import ledger from '../../../data/video/course-video-claims.json';
import CourseDetailPage from '../../../app/(public)/courses/[slug]/page';
import { GET as courseApi } from '../../../app/api/lms/courses/[slug]/route';
import { GET as courseListApi } from '../../../app/api/lms/courses/route';
import { projectLearnerCourseMeta } from '@/lib/lms/learner-course-meta';
import { clearedVideoUrl } from './cleared-course-video.mjs';
import { clearedCourseVideoUrl } from './course-video-claims';

const withheld = ledger.videos.filter((v) => v.verdict === 'withheld');
const clear = ledger.videos.filter((v) => v.verdict === 'clear');
const youtube = 'https://www.youtube.com/watch?v=ivoWtiCSDx8';
const file = clear.flatMap((v) => v.urls).find((url) => url.endsWith('.mp4'))!;
const SLUG = 'a-course';
const PICTURE = 'https://carsi.com.au/a-course.webp';

// Anything that is not exactly a cleared address, including each form an earlier version missed.
const NOT_LISTED: unknown[] = [
  'https://example.org/new.mp4',
  'https://www.youtube.com/watch?v=abcdefghijk',
  'https://vimeo.com/123456789',
  'https://www.youtube.com/watch?app=desktop&v=ivoWtiCSDx8',
  'https://www.youtube.com/watch?origin=https://carsi.com.au&v=2Q2ZKFMMMKc',
  'https://www.youtube.com/watch?v=2Q2ZKFMMMKc&v=ivoWtiCSDx8',
  'https://www.youtube.com/watch?v=ivoWtiCSDx8&v=2Q2ZKFMMMKc',
  'https://www.youtube.com/watch?v=ivoWtiCSDx8&playlist=2Q2ZKFMMMKc',
  'https://www.youtube.com/embed/ivoWtiCSDx8?playlist=2Q2ZKFMMMKc',
  `${youtube},https://www.youtube.com/watch?v=2Q2ZKFMMMKc`,
  `${youtube} https://www.youtube.com/watch?v=2Q2ZKFMMMKc`,
  `${youtube}#https://youtu.be/2Q2ZKFMMMKc`,
  'https://youtu.be/ivoWtiCSDx8',
  'trailer.mp4',
  '/videos/new trailer.mp4',
  file.replace(/\.mp4$/, ''),
  file.replace('/upload/', '/upload/q_auto/'),
  `https://example.org/${file.split('/').pop()}`,
  file.toUpperCase(),
  '', ' ', null, undefined, 7, [youtube], { url: youtube },
];

function row(introVideoUrl: unknown, slug = SLUG) {
  return {
    id: 'c1', slug, title: 'A course', shortDescription: 'Short.', description: 'Long.',
    priceAud: { toString: () => '29' }, isFree: false, iicrcDiscipline: null, thumbnailUrl: PICTURE,
    level: null, category: null, tags: [], status: 'published', cecHours: null, durationHours: null,
    updatedAt: new Date('2026-12-27T00:00:00Z'), instructor: null, meta: { introVideoUrl }, modules: [],
    _count: { modules: 0 },
  };
}

async function pageHtml(slug = SLUG) {
  return renderToStaticMarkup(await CourseDetailPage({ params: Promise.resolve({ slug }) }));
}

/** What the course page gives a visitor (the player) and a search engine (the data), separately. */
async function coursePage(stored: unknown, slug = SLUG) {
  findFirst.mockResolvedValue(row(stored, slug));
  const html = await pageHtml(slug);
  const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]))
    .filter((schema) => schema['@type'] === 'VideoObject');
  return {
    html,
    players: [...html.matchAll(/<(?:iframe|video)\b[^>]*?\ssrc="([^"]*)"/g)].map((match) => match[1].replace(/&amp;/g, '&')),
    playerTags: (html.match(/<(?:iframe|video)\b/g) ?? []).length,
    dataUrls: data.map((schema) => schema.url),
  };
}

async function courseApiVideo(stored: unknown, slug = SLUG) {
  findFirst.mockResolvedValue(row(stored, slug));
  const response = await courseApi(new NextRequest('https://carsi.com.au/api'), {
    params: Promise.resolve({ slug }),
  });
  expect(response.status).toBe(200);
  return (await response.json()).intro_video_url;
}

beforeEach(() => {
  process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/test';
  delete process.env.NEXT_PHASE;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  delete process.env.DATABASE_URL;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Where the page's player must point for a listed address. */
const playerFor = (url: string) =>
  url.replace(/^https:\/\/www\.youtube\.com\/watch\?v=(.+)$/, 'https://www.youtube-nocookie.com/embed/$1?rel=0&modestbranding=1');

describe('every cleared video shows', () => {
  // On the course it was reviewed for: one that shows a credit number may play on no other.
  const videos = clear.flatMap((v) => v.urls.map((url) => ({ url, slug: v.slug })));

  it('in the player, and in the data for search engines', async () => {
    expect(videos.length).toBeGreaterThan(0);
    for (const { url, slug } of videos) {
      const { players, playerTags, dataUrls } = await coursePage(url, slug);
      expect(players, url).toEqual([playerFor(url)]);
      expect(playerTags, url).toBe(1);
      expect(dataUrls, url).toEqual([url]);
    }
  });

  it('in the course API', async () => {
    for (const { url, slug } of videos) expect(await courseApiVideo(url, slug)).toBe(url);
  });
});

describe.each([
  ['withheld', withheld.flatMap((v) => v.urls) as unknown[]],
  ['not exactly on the list', NOT_LISTED],
])('no video that is %s shows', (_, values) => {
  it('in the player or the data: the page shows the course picture', async () => {
    expect(values.length).toBeGreaterThanOrEqual(26);
    for (const stored of values) {
      const { html, playerTags, dataUrls } = await coursePage(stored);
      expect(playerTags, String(stored)).toBe(0);
      expect(dataUrls, String(stored)).toEqual([]);
      expect(html, String(stored)).toContain(`<img src="${PICTURE}"`);
      expect(html).not.toContain('2Q2ZKFMMMKc');
    }
  });

  it('in the course API', async () => {
    for (const stored of values) expect(await courseApiVideo(stored), String(stored)).toBeNull();
  });
});

describe('paths that carry no course video address', () => {
  // The page can also load a course from an upstream origin, which is switched off (always ''). If
  // it is ever switched on, this fails: that answer must go through clearedCourseVideoUrl first.
  it('the course page when the database read fails', async () => {
    findFirst.mockRejectedValue(new Error('database down'));
    const fetched = vi.fn();
    vi.stubGlobal('fetch', fetched);
    await expect(pageHtml()).rejects.toThrow(/404/);
    expect(fetched).not.toHaveBeenCalled();
  });

  it('the course list', async () => {
    findMany.mockResolvedValue([row(youtube)]);
    const body = JSON.stringify(await (await courseListApi()).json());
    expect(body).toContain(SLUG);
    expect(body).not.toContain('ivoWtiCSDx8');
  });

  it('learner course data', () => {
    for (const video of ledger.videos) {
      const meta = { program: 'Floor care', introVideoUrl: video.urls[0], introThumbnailUrl: '/a.webp' };
      expect(projectLearnerCourseMeta(meta)).toEqual({ program: 'Floor care', introThumbnailUrl: '/a.webp' });
    }
  });
});

describe('the rule itself', () => {
  it('ignores only spaces around a stored address', () => {
    expect(clearedCourseVideoUrl(` ${youtube}\n`, SLUG)).toBe(youtube);
  });

  it('stops showing a video whose credit number no longer matches an approval in force', () => {
    const slug = 'renewed-course';
    const approvedHours = 1;
    const first = { approvedHours, approvedAt: '2024-01-18', expiresAt: '2027-01-18' };
    const renewal = { approvedHours: 2, approvedAt: '2027-02-08', expiresAt: '2030-02-08' };
    const approvals = [
      { slug, status: 'approved', ...renewal, priorPeriods: [first] },
      { slug: 'on-hold', status: 'not_submitted', priorPeriods: [{ ...first, expiresAt: '2027-01-03' }] },
    ];
    const lapses = Date.parse(first.expiresAt);
    const review = { slug, urls: [youtube], verdict: 'clear', saysAccredited: null, cecHoursShown: approvedHours };
    const shown = (over: object, at: number) => {
      const video = { ...review, ...over };
      return clearedVideoUrl(youtube, video.slug, [video], approvals, new Date(at));
    };
    expect(shown({}, lapses - 1)).toBe(youtube);
    expect(shown({}, lapses)).toBeNull();
    expect(shown({ cecHoursShown: approvedHours + 1 }, lapses - 1)).toBeNull();
    expect(shown({}, Date.parse(first.approvedAt) - 1)).toBeNull();
    expect(shown({}, Date.parse(first.approvedAt))).toBe(youtube);
    expect(shown({ cecHoursShown: 2 }, Date.parse(renewal.approvedAt) - 1)).toBeNull();
    expect(shown({ cecHoursShown: 2 }, Date.parse(renewal.approvedAt))).toBe(youtube);
    expect(shown({ slug: 'on-hold' }, Date.parse('2027-01-03') - 1)).toBe(youtube);
    expect(shown({ slug: 'on-hold' }, Date.parse('2027-01-03'))).toBeNull();
    expect(shown({ slug: 'not-approved' }, lapses - 1)).toBeNull();
    expect(shown({ cecHoursShown: null }, lapses)).toBe(youtube);
    expect(shown({ verdict: 'withheld' }, lapses - 1)).toBeNull();
    expect(shown({ saysAccredited: 'on screen' }, lapses - 1)).toBeNull();
  });

  // The number would be read as the credit of the course whose page shows it.
  it('shows a video with a credit number only on the course it was cleared for', () => {
    const term = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18' };
    const approvals = [
      { slug: 'made-for', status: 'approved', ...term },
      { slug: 'also-approved', status: 'approved', ...term },
      { slug: 'waiting', status: 'submitted' },
    ];
    const at = new Date('2026-12-29T00:00:00Z');
    const on = (course: string, cecHoursShown: number | null) =>
      clearedVideoUrl(
        youtube,
        course,
        [{ slug: 'made-for', urls: [youtube], verdict: 'clear', saysAccredited: null, cecHoursShown }],
        approvals,
        at
      );
    expect(on('made-for', 1)).toBe(youtube);
    expect(on(' Made-For ', 1)).toBe(youtube);
    for (const course of ['waiting', 'also-approved', 'not-listed', '']) {
      expect(on(course, 1), course).toBeNull();
      expect(on(course, null), course).toBe(youtube);
    }
  });

  it('withholds an address that any review withholds', () => {
    const review = { slug: 'x', urls: [youtube], verdict: 'clear', saysAccredited: null, cecHoursShown: null };
    expect(clearedVideoUrl(youtube, 'x', [review, { ...review, verdict: 'withheld' }], [])).toBeNull();
  });
});
