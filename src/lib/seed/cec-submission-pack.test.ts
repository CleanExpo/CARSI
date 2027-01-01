import { spawnSync } from 'node:child_process';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ register: { version: 1, approvals: [] as unknown[] } }));
vi.mock('../../../data/seed/cec-approvals.json', () => ({ default: h.register }));

import type { CatalogCourse } from './courses-catalog-types';
import { buildPack } from '../../../scripts/generate-cec-submission';

/**
 * The pack goes to the IICRC, so what it says about a course's approvals must follow their dates.
 * It used to read `status` alone: a course on hold was called a first submission while its credit
 * still ran, and an approval that had ended, or not started, was called current.
 */
const A = {
  approvedHours: 1,
  approvedAt: '2024-01-18',
  expiresAt: '2027-01-03',
  iicrcReference: 'A',
};
const B = {
  approvedHours: 2,
  approvedAt: '2027-02-08',
  expiresAt: '2030-02-08',
  iicrcReference: 'B',
};
const A_TEXT = '1 CEC hour(s), ref A, 18 January 2024 to 3 January 2027';
const B_TEXT = '2 CEC hour(s), ref B, 8 February 2027 to 8 February 2030';

const pack = (entry: object | null) => {
  h.register.approvals = entry ? [{ slug: 'course-x', ...entry }] : [];
  return buildPack(
    { slug: 'course-x', title: 'Course X', durationHours: 2 } as CatalogCourse,
    null
  );
};

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-29T03:00:00Z') }));
afterEach(() => vi.useRealTimers());

describe('IICRC submission pack', () => {
  it.each(['not_submitted', 'submitted'])(
    'an approval still running on a course marked %s is a renewal, with its hours',
    (status) => {
      const text = pack({ status, approvedHours: null, priorPeriods: [A] });
      expect(text).toContain('# IICRC CEC Course Approval Renewal');
      expect(text).toContain(`**Approvals on record:** ${A_TEXT} (in force now).`);
      expect(text).toContain('**CEC credit:** 1 CEC hour(s) approved until 3 January 2027.');
      expect(text).toContain(`**${status}** — ${A_TEXT} (in force now)`);
      expect(text).not.toContain('before any CEC claim');
    }
  );

  it('a renewal that has not started is not called current', () => {
    const text = pack({ status: 'approved', ...B, priorPeriods: [A] });
    expect(text).toContain(`${A_TEXT} (in force now); ${B_TEXT} (not started yet)`);
    expect(text).toContain('**CEC credit:** 1 CEC hour(s) approved until 3 January 2027.');
  });

  it.each([
    [
      'the moment it ends',
      '2027-01-03T00:00:00Z',
      { status: 'approved', ...A },
      `${A_TEXT} (ended)`,
    ],
    [
      'before it starts',
      '2027-02-07T23:59:59Z',
      { status: 'approved', ...B },
      `${B_TEXT} (not started yet)`,
    ],
  ])('claims nothing %s', (_name, now, entry, record) => {
    vi.setSystemTime(new Date(now));
    const text = pack(entry);
    expect(text).toContain(`**Approvals on record:** ${record}.`);
    expect(text).toContain('**CEC credit:** no approval is in force today, and none is claimed.');
  });

  it.each([
    ['a course not on the register', null],
    ['a course waiting for its first approval', { status: 'submitted', approvedHours: null }],
  ])('%s is a first submission that claims nothing', (_name, entry) => {
    const text = pack(entry);
    expect(text).toContain('# IICRC CEC Course Approval Submission');
    expect(text).toContain('**CEC credit:** none claimed.');
    expect(text).not.toContain('Approvals on record');
  });

  it('says to keep earlier approvals, and dates the pack in Brisbane', () => {
    vi.setSystemTime(new Date('2026-12-28T20:00:00Z'));
    const text = pack(null);
    expect(text).toContain('`priorPeriods` unchanged first');
    expect(text).toContain('Prepared 29 December 2026');
  });
});

it('refuses --out without a file name instead of printing the pack as if it had been saved', () => {
  for (const after of [[], ['--other'], ['one.md', '--out', 'two.md']]) {
    const run = spawnSync(
      process.execPath,
      ['--import', 'tsx', 'scripts/generate-cec-submission.ts', 'water-damage-essentials', '--out', ...after],
      { encoding: 'utf8' }
    );
    expect(run.status).toBe(1);
    expect(run.stdout).toBe('');
    expect(run.stderr).toMatch(/--out needs a file name|Usage/i);
  }
});
