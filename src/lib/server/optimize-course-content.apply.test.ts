import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  adminGetCourse: vi.fn(),
  adminUpdateCourse: vi.fn(),
  courseToAdminDto: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
  complete: vi.fn(),
  executeRaw: vi.fn(),
}));

vi.mock('@/lib/admin/admin-courses-service', () => ({
  adminGetCourse: mocks.adminGetCourse,
  adminUpdateCourse: mocks.adminUpdateCourse,
  courseToAdminDto: mocks.courseToAdminDto,
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    lmsCourse: { findUnique: mocks.findUnique, update: mocks.update },
    $executeRaw: mocks.executeRaw,
  },
}));
vi.mock('@/lib/admin/admin-session', () => ({ getAdminSessionOrNull: async () => ({ email: 'admin' }) }));
vi.mock('./anthropic-client', () => ({
  resolveAnthropicConfig: () => ({ configured: true }), anthropicComplete: mocks.complete,
  AnthropicAPIError: class extends Error {},
}));

import { NextRequest } from 'next/server';

import { AiProcessingBlockedError } from '@/lib/ai-governance/errors';

import { POST } from '@/../app/api/admin/courses/[id]/optimize/apply/route';
import { applyOptimizedCourseDraft, draftCourseOptimizationForReview, generateOptimizedCourseDraft } from './optimize-course-content';

const draft = {
  token: 'reviewed-draft',
  generatedAt: '2026-09-30T00:00:00.000Z',
  title: 'Course',
  description: 'Course description',
  modules: [{ title: 'Draft module title', textContent: 'Rewritten practical lesson.' }],
  sourceSha256: 'now',
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.adminGetCourse.mockResolvedValue({ meta: { optimizeDraft: draft }, modules: [] });
  mocks.adminUpdateCourse.mockResolvedValue({ id: 'course-id' });
  mocks.findUnique.mockResolvedValue({ meta: { optimizeDraft: draft, retained: 'yes' } });
  mocks.update.mockResolvedValue({ id: 'course-id' });
});

describe('applying an optimised draft preserves CEC ownership', () => {
  it.each(['generate', 'apply', 'cron'])('rejects structured curriculum before provider or mutation in %s', async (mode) => {
    mocks.adminGetCourse.mockResolvedValue({ meta: { optimizeDraft: draft, curriculumPersistence: null }, modules: [] });
    const operation = mode === 'generate' ? generateOptimizedCourseDraft('course-id')
      : mode === 'apply' ? applyOptimizedCourseDraft('course-id', draft.token)
      : draftCourseOptimizationForReview('course-id');
    await expect(operation).rejects.toMatchObject({ status: 409 });
    expect(mocks.complete).not.toHaveBeenCalled();
    expect(mocks.adminUpdateCourse).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.courseToAdminDto).not.toHaveBeenCalled();
  });
  it.each([
    { label: 'stale imported hours', cecHours: '99', resolvedCecHours: null },
    { label: 'registry-approved hours', cecHours: '99', resolvedCecHours: '1' },
    { label: 'no stored hours', cecHours: null, resolvedCecHours: null },
  ])('does not submit CEC changes for $label', async ({ label: _label, ...hours }) => {
    const dto = {
      title: 'Original course title',
      description: 'Original description',
      thumbnailUrl: 'https://example.test/cover.jpg',
      introVideoUrl: 'https://example.test/intro.mp4',
      introThumbnailUrl: 'https://example.test/intro.jpg',
      isFree: false,
      priceAud: 49,
      published: true,
      ...hours,
      contentSha256: 'now',
      durationHours: '2',
      iicrcDiscipline: null,
      level: 'beginner',
      category: 'restoration',
      modules: [
        {
          id: 'module-id',
          title: 'Original module title',
          textContent: '',
          videoUrl: 'https://example.test/module.mp4',
          quiz: { title: 'Retained quiz' },
        },
      ],
    };
    mocks.courseToAdminDto.mockReturnValue(dto);

    await applyOptimizedCourseDraft('course-id', draft.token);

    expect(mocks.adminUpdateCourse).toHaveBeenCalledOnce();
    const [id, input] = mocks.adminUpdateCourse.mock.calls[0];
    expect(id).toBe('course-id');
    expect(input).not.toHaveProperty('cecHours');
    expect(input).toMatchObject({
      title: dto.title,
      description: dto.description,
      isFree: false,
      priceAud: 49,
      published: true,
      durationHours: 2,
      modules: [
        {
          id: 'module-id',
          title: 'Original module title',
          textContent: 'Rewritten practical lesson.',
          videoUrl: 'https://example.test/module.mp4',
          quiz: { title: 'Retained quiz' },
        },
      ],
    });
    const savedMeta = mocks.update.mock.calls[0][0].data.meta;
    expect(savedMeta).toMatchObject({ retained: 'yes', optimizeAppliedAt: expect.any(String) });
    expect(savedMeta).not.toHaveProperty('optimizeDraft');
  });
});

describe('a draft written from older course content', () => {
  const dto = { title: 'Course', description: '', modules: [], contentSha256: 'now', contentDigest: 'form-now' };
  const store = (sourceSha256?: string) =>
    mocks.adminGetCourse.mockResolvedValue({ meta: { optimizeDraft: { ...draft, sourceSha256 } }, modules: [] });

  it.each(['before', undefined])('is refused when written from %s', async (source) => {
    store(source);
    mocks.courseToAdminDto.mockReturnValue(dto);
    await expect(applyOptimizedCourseDraft('course-id', draft.token)).rejects.toMatchObject({ status: 409 });
    expect(mocks.adminUpdateCourse).not.toHaveBeenCalled();
  });

  it('is refused when neither the draft nor the course carries a content hash', async () => {
    store(undefined);
    mocks.courseToAdminDto.mockReturnValue({ ...dto, contentSha256: undefined });
    await expect(applyOptimizedCourseDraft('course-id', draft.token)).rejects.toMatchObject({ status: 409 });
    expect(mocks.adminUpdateCourse).not.toHaveBeenCalled();
  });

  it('is applied over the content it was written from, and passes on that content', async () => {
    store('now');
    mocks.courseToAdminDto.mockReturnValue(dto);
    await applyOptimizedCourseDraft('course-id', draft.token);
    expect(mocks.adminUpdateCourse.mock.calls[0]![1]).toMatchObject({ contentDigest: 'form-now' });
  });

  it('is refused, and kept, when the course changes at the moment of saving', async () => {
    store('now');
    mocks.courseToAdminDto.mockReturnValue(dto);
    mocks.adminUpdateCourse.mockRejectedValue(new Error('COURSE_CONTENT_CHANGED'));
    await expect(applyOptimizedCourseDraft('course-id', draft.token)).rejects.toMatchObject({ status: 409 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});

describe('the save request from the review page', () => {
  const dto = { title: 'Course', description: '', modules: [], contentSha256: 'now', contentDigest: 'form-now' };
  const typed = [{ title: 'Typed', textContent: 'Text sent with the request.' }];
  const send = (body: unknown) =>
    POST(
      new NextRequest('https://example.test/apply', { method: 'POST', body: JSON.stringify(body) }),
      { params: Promise.resolve({ id: 'course-id' }) }
    );
  const store = (optimizeDraft: unknown) =>
    mocks.adminGetCourse.mockResolvedValue({ meta: { optimizeDraft }, modules: [] });

  beforeEach(() => {
    vi.stubEnv('DATABASE_URL', 'postgres://unused');
    mocks.courseToAdminDto.mockReturnValue(dto);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ['another token', draft, 'other', 409],
    ['no stored draft', undefined, draft.token, 409],
    ['a stored draft with no content hash', { ...draft, sourceSha256: undefined }, draft.token, 409],
    ['a stored draft from older content', { ...draft, sourceSha256: 'before' }, draft.token, 409],
    ['no token', draft, undefined, 400],
  ])('is refused with %s, whatever else it carries', async (_label, stored, token, status) => {
    store(stored);
    const res = await send({ ...draft, token, modules: typed, sourceSha256: 'now' });
    expect(res.status).toBe(status);
    expect(mocks.adminUpdateCourse).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('applies the stored text, not text sent with the request', async () => {
    store(draft);
    const res = await send({ token: draft.token, modules: typed });
    expect(res.status).toBe(200);
    expect(mocks.adminUpdateCourse.mock.calls[0]![1].modules).toMatchObject([
      { textContent: 'Rewritten practical lesson.' },
    ]);
  });
});

describe('copied standard text split from the name of the standard', () => {
  const copied =
    'The restorer shall set a drying goal. The restorer shall read moisture daily. '.repeat(3) +
    'The restorer shall verify the goal before leaving.\n\nSecond paragraph.\n\nThird paragraph.';
  const dto = (textContent: string, extra = {}) => ({
    title: 'Drying basics',
    description: '',
    category: null as string | null,
    level: null as string | null,
    iicrcDiscipline: null as string | null,
    priceAud: 0,
    contentSha256: 'now',
    modules: [{ id: 'm', title: 'Readings', textContent }],
    ...extra,
  });
  const named = 'Aligned to ANSI/IICRC S500';

  // The preview is saved with a raw statement, so that is the call that must not happen.
  it('would save a clean preview (the control for the two tests below)', async () => {
    mocks.courseToAdminDto.mockReturnValue(dto('Read the meter.', { title: named }));
    mocks.complete.mockResolvedValue(
      Array(3).fill('Read each point twice, write the number down and date it. '.repeat(4)).join('\n\n')
    );
    mocks.executeRaw.mockResolvedValue(1);
    await generateOptimizedCourseDraft('course-id');
    expect(mocks.executeRaw).toHaveBeenCalledOnce();
  });

  it.each(['title', 'description', 'category', 'level', 'iicrcDiscipline'])(
    'is refused before the model is called when only the %s names the standard',
    async (field) => {
      mocks.courseToAdminDto.mockReturnValue(dto(copied, { [field]: named }));
      await expect(generateOptimizedCourseDraft('course-id')).rejects.toMatchObject({
        status: 400,
      });
      expect(mocks.complete).not.toHaveBeenCalled();
      expect(mocks.executeRaw).not.toHaveBeenCalled();
    }
  );

  it('answers with a plain message, not a server error, when the provider check refuses', async () => {
    mocks.courseToAdminDto.mockReturnValue(dto('Read the meter.', { title: named }));
    mocks.complete.mockRejectedValue(
      new AiProcessingBlockedError(
        { eligible: false, code: 'iicrc_standard_excerpt', reason: 'x' },
        'Use your own words.',
        'course_optimizer'
      )
    );
    await expect(generateOptimizedCourseDraft('course-id')).rejects.toMatchObject({
      status: 400,
      message: 'Use your own words.',
    });
  });

  const plainCourse = 'Read the meter and write the number down with the date. '.repeat(8);
  const hidden = 'Below &lt; 40%. Section 4.1, Section 4.2, Section 4.3. Above &gt; 20 C.';
  const tagged = 'Section <b>4.1</b>, Section&nbsp;4.2 and Section <i>4.3</i>';

  it.each([
    ['lesson text between "less than" and "greater than" signs', () => dto(`<p>${plainCourse}${hidden}</p>`, { title: named })],
    ['a description between those signs', () => dto(plainCourse, { title: named, description: hidden })],
    ['a category between those signs', () => dto(plainCourse, { title: named, category: 'A < 4. Section 4.1, Section 4.2, Section 4.3 > 2' })],
    ['a title with tags inside the citations', () => dto(plainCourse, { title: `${named} ${tagged}` })],
    ['a level with tags inside the citations', () => dto(plainCourse, { title: named, level: tagged })],
  ])('is refused before the model is called for %s', async (_, course) => {
    mocks.courseToAdminDto.mockReturnValue(course());
    await expect(generateOptimizedCourseDraft('course-id')).rejects.toMatchObject({ status: 400 });
    expect(mocks.complete).not.toHaveBeenCalled();
  });

  it.each([
    ['title', () => dto('Read the meter and write it down.', { title: named })],
    ['original lesson text', () => dto(`Read the meter. ${named}.`)],
  ])('is refused in the reply when only the %s names the standard', async (_, course) => {
    mocks.courseToAdminDto.mockReturnValue(course());
    mocks.complete.mockResolvedValue(copied);
    mocks.executeRaw.mockResolvedValue(1);
    await expect(generateOptimizedCourseDraft('course-id')).rejects.toMatchObject({ status: 502 });
    expect(mocks.complete).toHaveBeenCalled();
    expect(mocks.executeRaw).not.toHaveBeenCalled();
  });
});
