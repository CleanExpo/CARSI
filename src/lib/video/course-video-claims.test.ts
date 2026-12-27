import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findFirst } = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { lmsCourse: { findFirst } } }));
vi.mock('@/lib/server/course-prerequisites', () => ({ listCoursePrerequisiteLinks: async () => [] }));

import ledger from '../../../data/video/course-video-claims.json';
import { getPublishedCourseDetailBySlugFromDatabase } from '@/lib/server/public-courses-list';
import { getCecApprovalEntries } from '@/lib/seed/cec-approvals';
import { projectLearnerCourseMeta } from '@/lib/lms/learner-course-meta';
import { isClearedCourseVideo, isReviewInForce } from './course-video-claims';

const withheld = ledger.videos.filter((v) => v.verdict === 'withheld');
const clear = ledger.videos.filter((v) => v.verdict === 'clear');

function row(slug: string, introVideoUrl: string) {
  return {
    id: slug, slug, title: slug, shortDescription: null, description: null,
    priceAud: { toString: () => '29' }, isFree: false, iicrcDiscipline: null, thumbnailUrl: null,
    level: null, category: null, tags: [], status: 'published', cecHours: null, durationHours: null,
    updatedAt: new Date('2026-12-27T00:00:00Z'), instructor: null, meta: { introVideoUrl }, modules: [],
    _count: { modules: 0 },
  };
}

async function shownVideo(slug: string, url: string) {
  findFirst.mockResolvedValue(row(slug, url));
  return (await getPublishedCourseDetailBySlugFromDatabase(slug))?.intro_video_url;
}

beforeEach(() => {
  process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:5432/test';
  delete process.env.NEXT_PHASE;
});

describe('course videos on public pages', () => {
  it('withheld ones never reach the public course page', async () => {
    expect(withheld.length).toBeGreaterThanOrEqual(50);
    for (const video of withheld) {
      for (const url of video.urls) expect(await shownVideo(video.slug, url), url).toBeNull();
    }
  });

  it('cleared ones still show', async () => {
    expect(clear.length).toBeGreaterThan(0);
    for (const video of clear) {
      expect(await shownVideo(video.slug, video.urls[0])).toBe(video.urls[0]);
    }
  });

  it('stay hidden in any version, transformation or query form', async () => {
    const { slug, urls } = withheld[0];
    const file = urls[0].split('/').pop();
    for (const url of [
      `https://res.cloudinary.com/x/video/upload/q_auto/v9/any/${file}?a=1`,
      ` ${urls[0].replace(/\.mp4$/, '.webm')} `,
      'https://www.youtube.com/watch?app=desktop&v=2Q2ZKFMMMKc',
      'https://youtu.be/2Q2ZKFMMMKc?t=3',
    ]) expect(await shownVideo(slug, url), url).toBeNull();
  });

  it('a video nobody has reviewed is not shown', async () => {
    for (const url of [
      'https://example.org/new.mp4',
      'https://www.youtube.com/watch?app=desktop&v=abcdefghijk',
      'https://vimeo.com/123456789',
    ]) expect(await shownVideo('x', url), url).toBeNull();
  });

  it('a cleared video is recognised however its link is written', () => {
    for (const url of [
      'https://www.youtube.com/watch?app=desktop&v=ivoWtiCSDx8',
      'https://www.youtube.com/watch?app=desktop&amp;v=ivoWtiCSDx8',
      'https://youtu.be/ivoWtiCSDx8?t=3',
      'https://www.youtube.com/shorts/ivoWtiCSDx8',
    ]) expect(isClearedCourseVideo(url), url).toBe(true);
    expect(isClearedCourseVideo('')).toBe(false);
  });

  it('a link that names two videos, or a copy of the name on another host, is not cleared', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=2Q2ZKFMMMKc&v=ivoWtiCSDx8',
      'https://www.youtube.com/watch?v=ivoWtiCSDx8&v=2Q2ZKFMMMKc',
    ]) expect(isClearedCourseVideo(url), url).toBe(false);
    const file = clear.flatMap((v) => v.urls).find((url) => /\.mp4$/.test(url))!;
    expect(isClearedCourseVideo(file)).toBe(true);
    expect(isClearedCourseVideo(`https://example.org/${file.split('/').pop()}`)).toBe(false);
  });

  it('a video that shows a credit number stops showing when that approval lapses or differs', () => {
    const { slug, approvedHours, expiresAt } = getCecApprovalEntries().find(
      (entry) => entry.status === 'approved' && entry.expiresAt && entry.approvedHours
    )!;
    const lapses = Date.parse(expiresAt!);
    const review = { slug, verdict: 'clear', cecHoursShown: approvedHours! };
    expect(isReviewInForce(review, new Date(lapses - 1))).toBe(true);
    expect(isReviewInForce(review, new Date(lapses))).toBe(false);
    expect(isReviewInForce({ ...review, cecHoursShown: approvedHours! + 1 }, new Date(lapses - 1))).toBe(false);
    expect(isReviewInForce({ ...review, cecHoursShown: null }, new Date(lapses))).toBe(true);
    expect(isReviewInForce({ ...review, verdict: 'withheld' }, new Date(lapses - 1))).toBe(false);
  });

  it('no trailer address reaches a learner with the course data', () => {
    for (const video of ledger.videos) {
      const meta = { program: 'Floor care', introVideoUrl: video.urls[0], introThumbnailUrl: '/a.webp' };
      expect(projectLearnerCourseMeta(meta)).toEqual({ program: 'Floor care', introThumbnailUrl: '/a.webp' });
    }
  });
});
