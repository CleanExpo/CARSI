import { beforeEach, describe, expect, it, vi } from 'vitest';

const { findFirst } = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { lmsCourse: { findFirst } } }));
vi.mock('@/lib/server/course-prerequisites', () => ({ listCoursePrerequisiteLinks: async () => [] }));

import { videoKey as guardVideoKey } from '../../../scripts/check-live-video-claims.mjs';
import ledger from '../../../data/video/course-video-claims.json';
import { getPublishedCourseDetailBySlugFromDatabase } from '@/lib/server/public-courses-list';
import { isWithheldCourseVideo, videoKey } from './course-video-claims';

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

describe('withheld course videos', () => {
  it('never reach the public course page', async () => {
    expect(withheld.length).toBeGreaterThanOrEqual(50);
    for (const video of withheld) {
      for (const url of video.urls) expect(await shownVideo(video.slug, url), url).toBeNull();
    }
  });

  it('leave reviewed videos showing', async () => {
    expect(clear.length).toBeGreaterThan(0);
    for (const video of clear) {
      expect(await shownVideo(video.slug, video.urls[0])).toBe(video.urls[0]);
    }
  });

  it('are recognised in any version, transformation or query form', () => {
    const url = withheld[0].urls[0];
    const file = url.split('/').pop();
    expect(isWithheldCourseVideo(`https://res.cloudinary.com/x/video/upload/q_auto/v9/any/${file}?a=1`)).toBe(true);
    expect(isWithheldCourseVideo(` ${url.replace(/\.mp4$/, '.webm')} `)).toBe(true);
  });

  it('are identified the same way by the page and the daily guard', () => {
    const urls = [
      ...ledger.videos.flatMap((v) => v.urls),
      'https://www.youtube.com/watch?app=desktop&v=ivoWtiCSDx8',
      'https://youtu.be/ivoWtiCSDx8?t=3',
      'https://www.youtube.com/shorts/ivoWtiCSDx8',
      '/videos/Some-File.MP4#t=1',
      '',
    ];
    for (const url of urls) expect(videoKey(url), url).toBe(guardVideoKey(url));
  });
});
