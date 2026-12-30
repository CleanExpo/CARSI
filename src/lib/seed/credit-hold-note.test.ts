import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { registerStillGivesCredit, type CecApprovalEntry } from './cec-approvals';
import { CREDIT_HOLD_SLUGS, creditHoldImportRefusal, creditHoldReason } from './credit-hold';

interface Course {
  slug: string;
  status: string;
  isPublished?: boolean | null;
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

  it('are drafts in the catalogue while the register still gives their old credit', () => {
    const refused = courses.map((c) => creditHoldImportRefusal(c)).filter(Boolean);
    expect(refused).toEqual([]);
  });

  it('cannot be imported as published, by status or by the older flag', () => {
    expect(creditHoldImportRefusal({ slug, status: 'published' }, now)).toContain(slug);
    expect(creditHoldImportRefusal({ slug, status: 'in_review' }, now)).toContain(slug);
    expect(creditHoldImportRefusal({ slug, status: 'draft', isPublished: true }, now)).toContain(
      slug
    );
    expect(creditHoldImportRefusal({ slug, status: 'draft', isPublished: false }, now)).toBeNull();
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
