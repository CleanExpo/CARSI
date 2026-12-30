/** The live claims audit must read an approval's dates and hours, and the page's own course. */
import { describe, expect, it } from 'vitest';

import { cecClaimsIn, courseOfPage, unbackedClaims } from '../../../scripts/audit-live-iicrc-claims';

const first = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18' };
const approvals = [
  { slug: 'drying', status: 'approved', ...first },
  { slug: 'on-hold', status: 'not_submitted', priorPeriods: [{ ...first, expiresAt: '2027-01-03' }] },
];
const page = (slug: string) => `https://www.carsi.com.au/courses/${slug}`;
const ONE = ['1 CEC hours'];

describe('live claims audit', () => {
  it.each([
    ['an approval in force', page('drying'), ONE, '2027-01-17T23:59:59.999Z', []],
    ['an approval that has ended', page('drying'), ONE, '2027-01-18T00:00:00Z', ONE],
    ['a hold that has not reached its date', page('on-hold'), ONE, '2027-01-02T23:59:59.999Z', []],
    ['a hold that has', page('on-hold'), ONE, '2027-01-03T00:00:00Z', ONE],
    ['the wrong figure', page('drying'), ['1 CEC hours', '2 CEC hours'], '2026-12-29T00:00:00Z', ['2 CEC hours']],
    ['a course whose name contains an approved one', page('drying-advanced'), ONE, '2026-12-29T00:00:00Z', ONE],
    ['a page below an approved course', `${page('drying')}/extra`, ONE, '2026-12-29T00:00:00Z', ONE],
    ['a page that is not a course', 'https://www.carsi.com.au/pricing?x=/courses/drying', ONE, '2026-12-29T00:00:00Z', ONE],
  ])('%s', (_name, url, claims, at, unbacked) => {
    expect(unbackedClaims(url, claims, new Date(at), approvals)).toEqual(unbacked);
  });

  it('reads every claim on a page, not only the first', () => {
    expect(cecClaimsIn('Earn 1 IICRC CEC today. Then 2 CEC hours more.')).toEqual(['1 IICRC CEC', '2 CEC hours']);
    expect(cecClaimsIn('The IICRC asks for 14 CEC hours every 4 years.')).toEqual([]);
    expect(courseOfPage(`${page('drying')}/`)).toBe('drying');
  });
});
