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
import { getCecApprovalEntries } from '@/lib/seed/cec-approvals';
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

function row(introVideoUrl: unknown) {
  return {
    id: 'c1', slug: SLUG, title: 'A course', shortDescription: 'Short.', description: 'Long.',
    priceAud: { toString: () => '29' }, isFree: false, iicrcDiscipline: null, thumbnailUrl: PICTURE,
    level: null, category: null, tags: [], status: 'published', cecHours: null, durationHours: null,
    updatedAt: new Date('2026-12-27T00:00:00Z'), instructor: null, meta: { introVideoUrl }, modules: [],
    _count: { modules: 0 },
  };
}

async function pageHtml() {
  return renderToStaticMarkup(await CourseDetailPage({ params: Promise.resolve({ slug: SLUG }) }));
}

/** Every path that can put a course video in front of a visitor, given what is stored. */
const PATHS: Record<string, (stored: unknown) => Promise<string>> = {
  'course page, from the database': async (stored) => {
    findFirst.mockResolvedValue(row(stored));
    return pageHtml();
  },
  'course API': async (stored) => {
    findFirst.mockResolvedValue(row(stored));
    const response = await courseApi(new NextRequest('https://carsi.com.au/api'), {
      params: Promise.resolve({ slug: SLUG }),
    });
    expect(response.status).toBe(200);
    return JSON.stringify(await response.json());
  },
};
const showsVideo = (output: string) => /<iframe|<video|VideoObject|"intro_video_url":"/.test(output);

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

describe.each(Object.entries(PATHS))('%s', (name, output) => {
  it('shows every cleared video', async () => {
    expect(clear.length).toBeGreaterThan(0);
    for (const url of clear.flatMap((v) => v.urls)) {
      const shown = await output(url);
      expect(showsVideo(shown), url).toBe(true);
      expect(shown, url).toContain(url.replace('https://www.youtube.com/watch?v=', ''));
    }
  });

  it('shows no withheld video', async () => {
    expect(withheld.length).toBeGreaterThanOrEqual(50);
    for (const url of withheld.flatMap((v) => v.urls)) expect(showsVideo(await output(url)), url).toBe(false);
  });

  it('shows nothing that is not exactly on the list', async () => {
    for (const stored of NOT_LISTED) {
      const shown = await output(stored);
      expect(showsVideo(shown), String(stored)).toBe(false);
      expect(shown).not.toContain('2Q2ZKFMMMKc');
      if (name.startsWith('course page')) expect(shown).toContain(`<img src="${PICTURE}"`);
    }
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
    expect(clearedCourseVideoUrl(` ${youtube}\n`)).toBe(youtube);
  });

  it('stops showing a video whose credit number no longer matches an approval in force', () => {
    const approvals = getCecApprovalEntries();
    const { slug, approvedHours, expiresAt } = approvals.find(
      (entry) => entry.status === 'approved' && entry.expiresAt && entry.approvedHours
    )!;
    const lapses = Date.parse(expiresAt!);
    const review = { slug, urls: [youtube], verdict: 'clear', saysAccredited: null, cecHoursShown: approvedHours! };
    const shown = (over: object, at: number) => clearedVideoUrl(youtube, [{ ...review, ...over }], approvals, new Date(at));
    expect(shown({}, lapses - 1)).toBe(youtube);
    expect(shown({}, lapses)).toBeNull();
    expect(shown({ cecHoursShown: approvedHours! + 1 }, lapses - 1)).toBeNull();
    expect(shown({ slug: 'not-approved' }, lapses - 1)).toBeNull();
    expect(shown({ cecHoursShown: null }, lapses)).toBe(youtube);
    expect(shown({ verdict: 'withheld' }, lapses - 1)).toBeNull();
    expect(shown({ saysAccredited: 'on screen' }, lapses - 1)).toBeNull();
  });

  it('withholds an address that any review withholds', () => {
    const review = { slug: 'x', urls: [youtube], verdict: 'clear', saysAccredited: null, cecHoursShown: null };
    expect(clearedVideoUrl(youtube, [review, { ...review, verdict: 'withheld' }], [])).toBeNull();
  });
});
