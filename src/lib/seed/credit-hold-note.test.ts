import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * `meta.creditHoldNote` marks a course rewritten after its class was approved. Its old approval is
 * still in the register, so publishing it would show credit for text nobody approved. It stays a
 * draft until the register stops claiming that credit. Only the founder changes the register.
 */
interface Course {
  slug: string;
  status?: string;
  meta?: { creditHoldNote?: string };
}
interface Approval {
  slug: string;
  status: string;
  expiresAt?: string | null;
}

const seed = <T>(file: string): T =>
  JSON.parse(readFileSync(join(process.cwd(), 'data/seed', file), 'utf8')) as T;

function publishedWithoutHold(courses: Course[], approvals: Approval[], now: number): string[] {
  const claimed = new Set(
    approvals
      .filter((a) => a.status === 'approved' && !(Date.parse(a.expiresAt ?? '') <= now))
      .map((a) => a.slug)
  );
  return courses
    .filter((c) => c.meta?.creditHoldNote && c.status !== 'draft' && claimed.has(c.slug))
    .map((c) => c.slug);
}

const held: Course = { slug: 'a', status: 'published', meta: { creditHoldNote: 'Hold.' } };
const approval: Approval = { slug: 'a', status: 'approved', expiresAt: '2027-05-06' };
const now = Date.parse('2026-12-30');

describe('courses rewritten after their class approval', () => {
  it('stay drafts while the register still claims their old credit', () => {
    const { courses } = seed<{ courses: Course[] }>('courses-catalog.json');
    const { approvals } = seed<{ approvals: Approval[] }>('cec-approvals.json');
    expect(courses.filter((c) => c.meta?.creditHoldNote).length).toBeGreaterThan(0);
    expect(publishedWithoutHold(courses, approvals, Date.now())).toEqual([]);
  });

  it('are caught when published too early, and released once the credit is held', () => {
    expect(publishedWithoutHold([held], [approval], now)).toEqual(['a']);
    expect(publishedWithoutHold([held], [{ ...approval, status: 'not_submitted' }], now)).toEqual(
      []
    );
    expect(publishedWithoutHold([held], [{ ...approval, expiresAt: '2026-12-29' }], now)).toEqual(
      []
    );
    expect(publishedWithoutHold([{ ...held, status: 'draft' }], [approval], now)).toEqual([]);
  });
});
