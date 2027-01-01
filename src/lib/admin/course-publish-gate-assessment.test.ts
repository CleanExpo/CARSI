/**
 * GP-827: a course on the IICRC CEC approvals register completes only after a passed assessment (GP-432), so
 * the publish gate refuses one that gives the learner no quiz to take. A course not on the
 * register completes on lessons and is not held to this.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';

// The frozen list of 27/08/2026, on a day inside its approvals, so neither a hold on the real
// register nor the day the test runs on can turn the CEC course below into one without credit.
vi.mock(
  '../../../data/seed/cec-approvals.json',
  () => import('../../../config/fixtures/cec-approvals-2026-08-27.json')
);
vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T00:00:00Z') });
afterAll(() => vi.useRealTimers());

import { getCecApproval } from '@/lib/seed/cec-approvals';

import { assessmentBlockers, evaluatePublishGate, type PublishGateCourse } from './course-publish-gate';

// Approved on that list (the completion rule reads the same register).
const CEC_SLUG = 'introduction-to-porous-materials-drying';
const NON_CEC_SLUG = 'gp-827-course-with-no-cec-approval';
const QUIZ_ID = '11111111-2222-4333-8444-555555555555';

const question = {
  questionText: 'Q?',
  options: ['a', 'b', 'c', 'd'],
  correctIndex: 0,
  orderIndex: 0,
  points: 1,
  explanation: null,
};

function course(slug: string, opts: { quiz?: boolean; questions?: boolean; lesson?: 'body' | 'resource' | 'none' } = {}) {
  const { quiz = false, questions = true, lesson = 'none' } = opts;
  const reading = {
    id: 'r1',
    title: 'Reading',
    contentType: 'text',
    contentBody: '<p>Body</p>',
    orderIndex: 0,
    isPreview: false,
    resources: [],
  };
  const quizLesson =
    lesson === 'body'
      ? { ...reading, id: 'q1', title: 'Check', contentType: 'quiz', contentBody: QUIZ_ID }
      : lesson === 'resource'
        ? { ...reading, id: 'q1', title: 'Check', resources: [{ label: 'Check', url: `quiz:${QUIZ_ID}` }] }
        : null;
  const c: PublishGateCourse = {
    slug,
    title: 'Course',
    description: null,
    shortDescription: null,
    thumbnailUrl: null,
    status: 'in_review',
    isPublished: false,
    modules: [{ title: 'M1', orderIndex: 0, lessons: quizLesson ? [reading, quizLesson] : [reading] }],
    quizzes: quiz
      ? [{ id: QUIZ_ID, title: 'Check', passPercentage: 80, attemptsAllowed: 3, questions: questions ? [question] : [] }]
      : [],
  };
  return c;
}

describe('GP-827 publish gate: a CEC course must have a quiz a learner can reach', () => {
  it('refuses a CEC course with no quiz', () => {
    expect(assessmentBlockers(course(CEC_SLUG))).toEqual([expect.objectContaining({ check: 'assessment' })]);
  });

  it('refuses a CEC course whose quiz no lesson links (unreachable)', () => {
    expect(assessmentBlockers(course(CEC_SLUG, { quiz: true }))).toHaveLength(1);
  });

  it('refuses a CEC course whose linked quiz has no questions', () => {
    expect(assessmentBlockers(course(CEC_SLUG, { quiz: true, questions: false, lesson: 'body' }))).toHaveLength(1);
  });

  it('accepts a CEC course with a quiz lesson linking the quiz, by body or by resource', () => {
    expect(assessmentBlockers(course(CEC_SLUG, { quiz: true, lesson: 'body' }))).toEqual([]);
    expect(assessmentBlockers(course(CEC_SLUG, { quiz: true, lesson: 'resource' }))).toEqual([]);
  });

  it('refuses a CEC course with a second quiz no lesson links (completion needs every quiz passed)', () => {
    const c = course(CEC_SLUG, { quiz: true, lesson: 'body' });
    c.quizzes.push({ ...c.quizzes[0]!, id: '99999999-2222-4333-8444-555555555555', title: 'Orphan' });
    expect(assessmentBlockers(c)).toEqual([expect.objectContaining({ check: 'assessment', message: expect.stringMatching(/Orphan/) })]);
  });

  it.each([
    ['yet to start', '2026-12-05', '2026-12-20', 1],
    ['still running', '2026-11-01', '2026-12-20', 1],
    ['over', '2026-11-01', '2026-12-01', 0],
  ])('a course on hold whose credit is %s gives %s to %s: %i blocker(s)', (_n, approvedAt, expiresAt, blockers) => {
    const entry = getCecApproval(CEC_SLUG)!;
    const before = { ...entry };
    Object.assign(entry, {
      status: 'not_submitted',
      approvedHours: null,
      priorPeriods: [{ approvedHours: 1, approvedAt, expiresAt, iicrcReference: 'R' }],
    });
    try {
      expect(assessmentBlockers(course(CEC_SLUG))).toHaveLength(blockers);
    } finally {
      delete entry.priorPeriods;
      Object.assign(entry, before);
    }
  });

  it('does not hold a course without CEC approval to it (it completes on lessons)', () => {
    expect(assessmentBlockers(course(NON_CEC_SLUG))).toEqual([]);
  });

  it('is part of the publish decision', () => {
    const checks = evaluatePublishGate(course(CEC_SLUG), null).map((b) => b.check);
    expect(checks).toContain('assessment');
  });
});
