import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { offeredCecHours, resolveCourseCredit } from '@/lib/server/course-cec-hours';

import { registerStillGivesCredit, type CecApprovalEntry } from './cec-approvals';
import {
  CREDIT_HOLD_SLUGS,
  creditHoldImportRefusal,
  creditHoldReason,
  isCreditHeld,
  isUnapprovedRewrite,
} from './credit-hold';

interface Course {
  slug: string;
  status: string;
  meta?: { creditHoldNote?: string } | null;
}

const { courses } = JSON.parse(
  readFileSync(join(process.cwd(), 'data/seed/courses-catalog.json'), 'utf8')
) as { courses: Course[] };

/** Written out again on purpose: dropping a slug from the hold must change this test too. */
const HELD = [
  'introduction-to-biological-contaminants-and-treatments',
  'introduction-to-developing-a-drying-protocol',
  'introduction-to-drying-difficult-materials',
  'introduction-to-exterior-envelope-drying-strategies',
  'introduction-to-hvac-systems-and-drying-strategies',
  'introduction-to-large-loss-drying-projects',
  'introduction-to-upholstery-cleaning-and-drying',
];

const now = new Date('2026-12-30');
const slug = HELD[0]!;
const window = {
  approvedHours: 1,
  approvedAt: '2024-05-06',
  expiresAt: '2027-05-06',
  iicrcReference: 'ref',
};
const approved: CecApprovalEntry = { slug, status: 'approved', ...window };

describe('courses rewritten after their class approval', () => {
  it('are exactly the seven held courses, and each carries the note', () => {
    expect([...CREDIT_HOLD_SLUGS].sort()).toEqual(HELD);
    const noted = courses.filter((c) => c.meta?.creditHoldNote).map((c) => c.slug);
    expect(noted.sort()).toEqual(HELD);
  });

  it('carry a note that names where the hold is kept, not the approvals register', () => {
    for (const { slug: held, meta } of courses.filter((c) => HELD.includes(c.slug))) {
      expect(meta?.creditHoldNote, held).toContain('COURSE_REWRITES');
      expect(meta?.creditHoldNote, held).not.toMatch(/record the credit hold in cec-approvals/i);
    }
  });

  it('are drafts in the catalogue while the register still gives their old credit', () => {
    const refused = courses.map((c) => creditHoldImportRefusal(c)).filter(Boolean);
    expect(refused).toEqual([]);
  });

  it('can be imported only as drafts', () => {
    expect(creditHoldImportRefusal({ slug, status: 'published' }, now)).toContain(slug);
    expect(creditHoldImportRefusal({ slug, status: 'in_review' }, now)).toContain(slug);
    expect(creditHoldImportRefusal({ slug }, now)).toContain(slug);
    expect(creditHoldImportRefusal({ slug, status: 'draft' }, now)).toBeNull();
    expect(creditHoldImportRefusal({ slug, status: ' Draft ' }, now)).toBeNull();
    expect(creditHoldImportRefusal({ slug, status: 'draft', isPublished: false }, now)).toBeNull();
    expect(creditHoldImportRefusal({ slug, status: 'draft', isPublished: true }, now)).toContain(
      slug
    );
    expect(
      creditHoldImportRefusal({ slug: 'another-course', status: 'published' }, now)
    ).toBeNull();
  });
});

describe('when the register still gives credit', () => {
  it('counts a current approval, a future one and a pending renewal', () => {
    expect(registerStillGivesCredit(approved, now)).toBe(true);
    expect(
      registerStillGivesCredit(
        { ...approved, approvedAt: '2027-02-01', expiresAt: '2030-02-01' },
        now
      )
    ).toBe(true);
    expect(
      registerStillGivesCredit({ slug, status: 'submitted', priorPeriods: [window] }, now)
    ).toBe(true);
  });

  it('counts a period it cannot read', () => {
    expect(registerStillGivesCredit({ ...approved, expiresAt: null }, now)).toBe(true);
    expect(registerStillGivesCredit({ ...approved, approvedHours: null }, now)).toBe(true);
    expect(
      registerStillGivesCredit(
        { slug, status: 'submitted', priorPeriods: [{ ...window, expiresAt: 'soon' }] },
        now
      )
    ).toBe(true);
  });

  it('is over once every period has ended or none was recorded', () => {
    expect(registerStillGivesCredit({ ...approved, expiresAt: '2026-12-29' }, now)).toBe(false);
    expect(registerStillGivesCredit({ slug, status: 'not_submitted' }, now)).toBe(false);
    expect(registerStillGivesCredit(null, now)).toBe(false);
    expect(creditHoldReason(slug, now, { slug, status: 'not_submitted' })).toBeNull();
    expect(creditHoldReason(slug, now, approved)).toMatch(/stays a draft/);
  });
});

describe('credit for the rewritten text', () => {
  const day = (iso: string) => ({ firstCompletedAt: new Date(iso), completedAt: new Date(iso) });
  const before = '2026-12-29T13:59:59.999Z'; // 11:59 pm on 29/12/2026 in Brisbane
  const after = '2026-12-29T14:00:00.000Z';

  it.each(HELD)('%s earns and offers nothing once rewritten, and keeps earlier credit', (held) => {
    for (const use of ['certificate', 'claim'] as const) {
      const credit = (iso: string) =>
        resolveCourseCredit({ slug: held, enrollment: day(iso), use, now }).earnedHours;
      expect(credit(before)).toBe(1);
      expect(credit(after)).toBeNull();
      expect(credit('2027-03-01')).toBeNull();
    }
    expect(offeredCecHours(held, now)).toBeNull();
    expect(offeredCecHours(` ${held.toUpperCase()} `, now)).toBeNull();
  });

  it('keeps the credit of an earlier completion when the course is finished again', () => {
    const enrollment = { firstCompletedAt: new Date(before), completedAt: new Date('2027-01-10') };
    expect(resolveCourseCredit({ slug, enrollment, use: 'claim', now }).earnedHours).toBe(1);
  });

  it('settling the credit later never credits the days in between', () => {
    const settled = '2027-03-01T00:00:00+10:00';
    const rewrites = {
      [slug]: { rewrittenAt: '2026-12-30T00:00:00+10:00', creditResumesAt: settled },
    };
    const entries = [
      {
        slug,
        status: 'approved' as const,
        approvedHours: 1,
        approvedAt: '2027-03-01',
        expiresAt: '2030-03-01',
        priorPeriods: [{ approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18' }],
      },
    ] as unknown as Parameters<typeof resolveCourseCredit>[0]['entries'];
    const credit = (iso: string, use: 'certificate' | 'claim') =>
      resolveCourseCredit({ slug, enrollment: day(iso), use, now, entries, rewrites }).earnedHours;
    for (const use of ['certificate', 'claim'] as const) {
      expect(credit(before, use)).toBe(1);
      expect(credit('2027-01-10', use)).toBeNull();
      expect(credit('2027-02-28T13:59:59.999Z', use)).toBeNull();
      expect(credit('2027-03-02', use)).toBe(1);
    }
    expect(isCreditHeld(slug, new Date('2027-02-01'), rewrites)).toBe(true);
    expect(isCreditHeld(slug, new Date(settled), rewrites)).toBe(false);
  });

  it('treats an unreadable date as after the rewrite', () => {
    expect(isUnapprovedRewrite(slug, new Date('nonsense'))).toBe(true);
    expect(isUnapprovedRewrite('another-course', new Date('2027-01-01'))).toBe(false);
  });
});
