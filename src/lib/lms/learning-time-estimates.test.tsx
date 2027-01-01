import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

// The frozen list of 27/08/2026, so a renewal or a hold on the real register cannot change this test.
vi.mock(
  '../../../data/seed/cec-approvals.json',
  () => import('../../../config/fixtures/cec-approvals-2026-08-27.json')
);

import { matchesDuration } from '@/components/lms/CourseGrid';
import { CourseTextThumbnail } from '@/components/lms/CourseTextThumbnail';
import { CourseSchema } from '@/components/seo/JsonLd';
import { courseDurationIso, courseDurationLabel } from '@/lib/course-duration-label';
import { ESTIMATED_COURSE_SLUGS, getLearningTimeEstimate } from '@/lib/lms/learning-time-estimates';
import { isCecApprovedCourse } from '@/lib/seed/cec-approvals';

const PRINCIPLES = 'introduction-to-water-damage-principles';

describe('learning time estimates (GP-880)', () => {
  it('covers the 12 word-counted courses, each one on the approved list of 27/08/2026', () => {
    expect(ESTIMATED_COURSE_SLUGS).toHaveLength(12);
    for (const slug of ESTIMATED_COURSE_SLUGS) expect(isCecApprovedCourse(slug), slug).toBe(true);
  });

  it('turns the word count into a range of minutes', () => {
    expect(getLearningTimeEstimate(PRINCIPLES)).toEqual({ minMinutes: 45, maxMinutes: 57 });
    expect(getLearningTimeEstimate('introduction-to-structural-drying-concepts')).toEqual({
      minMinutes: 53,
      maxMinutes: 67,
    });
  });

  it('has no estimate for any other course', () => {
    expect(getLearningTimeEstimate('large-loss-mastery-course')).toBeNull();
    expect(getLearningTimeEstimate('constructor')).toBeNull();
    expect(getLearningTimeEstimate(null)).toBeNull();
  });

  it('shows minutes, never hours, and leaves other courses alone', () => {
    const estimate = getLearningTimeEstimate(PRINCIPLES);
    expect(courseDurationLabel('0.5', estimate)).toBe('Est. 45 to 57 min');
    expect(courseDurationIso({ duration_hours: null, duration_estimate: estimate })).toBe('PT57M');
    expect(courseDurationIso({ duration_hours: '2.5' })).toBe('PT2.5H');
    expect(courseDurationIso({ duration_hours: null })).toBeUndefined();
  });

  it('filters by the longer time, so a 53 to 67 minute course is not "1h or less"', () => {
    const at = (slug: string) =>
      ({ duration_estimate: getLearningTimeEstimate(slug) }) as Parameters<
        typeof matchesDuration
      >[0];
    expect(matchesDuration(at(PRINCIPLES), 'short')).toBe(true);
    const longer = at('introduction-to-structural-drying-concepts');
    expect(matchesDuration(longer, 'short')).toBe(false);
    expect(matchesDuration(longer, 'medium')).toBe(true);
  });

  it('reaches the course card and the structured data', () => {
    const estimate = getLearningTimeEstimate(PRINCIPLES);
    for (const variant of ['card', 'hero'] as const) {
      const html = renderToStaticMarkup(
        <CourseTextThumbnail title="Course" variant={variant} durationEstimate={estimate} />
      );
      expect(html, variant).toContain('Est. 45 to 57 min');
    }
    const schema = renderToStaticMarkup(
      <CourseSchema name="C" description="D" url="https://x.test" duration="PT57M" />
    );
    expect(schema).toContain('PT57M');
    expect(schema).not.toContain('PTPT');
  });
});
