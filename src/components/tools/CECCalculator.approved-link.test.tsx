/**
 * The calculator tells a learner how many CARSI courses with a current IICRC approval would
 * cover their remaining CECs. The learner must be able to go straight from that number to
 * the list of those approved courses, where each one can be bought. The existing "Browse
 * related CARSI courses" link goes to a discipline filter that also lists courses without a
 * CEC approval, so it cannot be the only way forward.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    createElement('a', { href }, children),
}));

import {
  APPROVED_CEC_COURSES_HREF,
  ApprovedCecCoursesLink,
} from '@/components/tools/CECCalculator';

describe('CEC calculator: link from the result to the approved courses', () => {
  it('points at the public list of courses approved for IICRC CECs', () => {
    expect(APPROVED_CEC_COURSES_HREF).toBe('/iicrc-cec-courses');
  });

  it('the destination route exists, so the link is never dead', () => {
    expect(
      existsSync(join(process.cwd(), 'app', '(public)', 'iicrc-cec-courses', 'page.tsx')),
    ).toBe(true);
  });

  it('renders a link to that list with plain wording', () => {
    const html = renderToStaticMarkup(createElement(ApprovedCecCoursesLink));
    expect(html).toContain('href="/iicrc-cec-courses"');
    expect(html).toContain('See CARSI courses approved for IICRC CECs');
  });
});

describe('CEC calculator: the actions under an in-progress result', () => {
  // Imported lazily so the next/link mock above is in place first.
  const load = () => import('@/components/tools/CECCalculator');

  it('with current approvals: the approved-courses link comes first, the browse link second', async () => {
    const { computeCecResult, CecResultActions } = await load();
    const result = computeCecResult('WRT', 'technician', 0, new Date('2026-12-15T00:00:00Z'));
    expect(result?.remaining).toBe(14);
    expect(result!.approvedCourses).toBeGreaterThan(0);
    const html = renderToStaticMarkup(
      createElement(CecResultActions, {
        disciplineCode: result!.discipline.code,
        approvedCourses: result!.approvedCourses,
      })
    );
    const approved = html.indexOf('href="/iicrc-cec-courses"');
    const browse = html.indexOf('href="/courses?discipline=WRT"');
    expect(approved).toBeGreaterThanOrEqual(0);
    expect(browse).toBeGreaterThan(approved);
  });

  it('with no current approval: no link to an empty approved list, the browse link stays', async () => {
    const { computeCecResult, CecResultActions } = await load();
    const result = computeCecResult('WRT', 'technician', 0, new Date('2099-01-01T00:00:00Z'));
    expect(result!.approvedCourses).toBe(0);
    const html = renderToStaticMarkup(
      createElement(CecResultActions, {
        disciplineCode: result!.discipline.code,
        approvedCourses: result!.approvedCourses,
      })
    );
    expect(html).not.toContain('/iicrc-cec-courses');
    expect(html).toContain('href="/courses?discipline=WRT"');
  });

  it('the link wording comes from the one owner of the approved phrase', async () => {
    const { APPROVED_FOR_IICRC_CECS } = await import('@/lib/iicrc/approved-wording');
    const html = renderToStaticMarkup(createElement(ApprovedCecCoursesLink));
    expect(html).toContain(`See CARSI courses ${APPROVED_FOR_IICRC_CECS}`);
  });

  it('the calculator renders these actions, not its own copy of them', () => {
    const src = readFileSync(
      join(process.cwd(), 'src', 'components', 'tools', 'CECCalculator.tsx'),
      'utf8'
    );
    const body = src.slice(src.indexOf('export function CECCalculator('));
    expect(body).toContain('<CecResultActions');
    expect(body).not.toContain('<ApprovedCecCoursesLink');
  });

  it('each accessible name starts with the visible link text', async () => {
    const { CecResultActions } = await load();
    const html = renderToStaticMarkup(
      createElement(CecResultActions, { disciplineCode: 'WRT', approvedCourses: 1 })
    );
    for (const m of html.matchAll(/aria-label="([^"]*)"/g)) {
      expect(m[1].startsWith('Browse related CARSI courses')).toBe(true);
    }
  });
});
