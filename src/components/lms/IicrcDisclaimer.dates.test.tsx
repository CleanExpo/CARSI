/**
 * What the notice says on the day an approval ends. Credit follows the approval's dates, so the
 * notice must too: a course back with the IICRC for its renewal still earns credit until then.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ register: { approvals: [] as object[] } }));
vi.mock('../../../data/seed/cec-approvals.json', () => ({ default: h.register }));

import { CEC_APPLICATION_SLUGS } from '@/lib/iicrc/cec-application-courses';
import { IICRC_DISCLAIMER } from '@/lib/iicrc/approved-wording';
import { mayNameTheIicrc, offeredCecHours } from '@/lib/server/course-cec-hours';

import { IicrcDisclaimer } from './IicrcDisclaimer';

const NOT_APPROVED = 'not currently approved for IICRC CECs';
const APPLIED = CEC_APPLICATION_SLUGS[0];
const ENDS = '2027-01-18';
const term = {
  approvedHours: 1,
  approvedAt: '2024-01-18',
  expiresAt: ENDS,
  iicrcReference: 'R1',
  evidence: 'list',
};

afterEach(() => vi.useRealTimers());

describe('the notice around the moment an approval ends', () => {
  // [path, slug, entry, shown before the end, shown after it]
  it.each([
    ['approved', 'course-x', { status: 'approved', ...term }, 'notice', 'denial'],
    ['back on the application list', APPLIED, { status: 'submitted', priorPeriods: [term] }, 'notice', 'denial'],
    ['on hold', 'course-x', { status: 'not_submitted', priorPeriods: [term] }, 'notice', 'nothing'],
    ['applied for, never approved', APPLIED, { status: 'submitted' }, 'denial', 'denial'],
  ])('%s', (_name, slug, entry, before, after) => {
    h.register.approvals = [{ slug, ...entry }];
    vi.useFakeTimers();
    for (const [at, expected] of [
      [Date.parse(ENDS) - 1, before],
      [Date.parse(ENDS), after],
    ] as const) {
      vi.setSystemTime(at);
      const html = renderToStaticMarkup(createElement(IicrcDisclaimer, { slug }));
      const said = !html ? 'nothing' : html.includes(NOT_APPROVED) ? 'denial' : 'notice';
      expect(said).toBe(expected);
      if (html) expect(html).toContain(IICRC_DISCLAIMER);
      // The notice and the credit a learner would be given agree.
      expect(offeredCecHours(slug)).toBe(said === 'notice' ? 1 : null);
      // So does the rest of the course page, which names the IICRC while credit is given.
      expect(mayNameTheIicrc(slug)).toBe(said === 'notice' || entry.status === 'approved');
    }
  });
});
