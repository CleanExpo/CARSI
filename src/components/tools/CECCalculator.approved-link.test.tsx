/**
 * The calculator tells a learner how many CARSI courses with a current IICRC approval would
 * cover their remaining CECs. The learner must be able to go straight from that number to
 * the list of those approved courses, where each one can be bought. The existing "Browse
 * related CARSI courses" link goes to a discipline filter that also lists courses without a
 * CEC approval, so it cannot be the only way forward.
 */
import { existsSync } from 'node:fs';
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
