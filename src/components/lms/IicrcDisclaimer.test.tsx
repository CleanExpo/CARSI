// @vitest-environment jsdom
/**
 * The IICRC application checklist wants its disclaimer before registration and at the start of the
 * course (founder ruling 19/12/2026, DECISIONS #63). This fails when the text changes, when an
 * approved or applied course loses it, when another course gains it, or when a screen that can
 * enrol a learner does not render it.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/lms/EnrolButton', () => ({
  EnrolButton: () => createElement('button', null, 'ENROL-BUTTON'),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/courses/x',
  useRouter: () => ({ push: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

import { CoursePublicDetail } from '@/components/lms/CoursePublicDetail';
import { IicrcDisclaimer } from '@/components/lms/IicrcDisclaimer';
import { IICRC_DISCLAIMER } from '@/lib/iicrc/approved-wording';
import { CEC_APPLICATION_SLUGS } from '@/lib/iicrc/cec-application-courses';
import { getApprovedCecSlugs, isCecApprovedCourse } from '@/lib/seed/cec-approvals';
import {
  APPLICANTS,
  EVER_APPROVED,
  RECORDED_APPROVED as approved,
  registerPeriods,
} from '@/test-utils/cec-register.mjs';

const catalogue = (
  JSON.parse(readFileSync('data/seed/courses-catalog.json', 'utf8')) as {
    courses: { slug: string; title: string }[];
  }
).courses;

/** Floor-care, product, admin and CCW courses carry no IICRC text (docs/agents/CLAUDE.md). */
const NOT_ELIGIBLE = [
  'commercial-floor-care-schools-childcare',
  'floor-care-onboarding-operational-readiness',
  'ccw-carsi-truckmount-operations',
  'neosan-labs-product-training',
  'agi-essentials-small-business',
  'social-media-marketing',
  'admin-sole-trader',
  'ccw-2-day-workshop',
];

/** True while an approval of the course is running today, whatever its status says. */
const running = (slug: string) => {
  const today = new Date().toISOString().slice(0, 10);
  return registerPeriods(slug).some((p) => p.approvedAt <= today && today < p.expiresAt);
};
const NOT_APPROVED = 'not currently approved for IICRC CECs';
const disclaimer = (slug: string) => renderToStaticMarkup(createElement(IicrcDisclaimer, { slug }));

function renderCoursePage(slug: string): string {
  return renderToStaticMarkup(
    createElement(CoursePublicDetail, {
      course: { slug, title: 'A course', price_aud: '29', is_free: false, thumbnailUrl: null },
      designation: null,
      priceLabel: '$29',
      priceNum: 29,
      learningOutcomes: [],
      audienceItems: [],
      cecApproved: isCecApprovedCourse(slug),
    })
  );
}

describe('IICRC disclaimer', () => {
  // The IICRC's words, typed out once here so that editing the constant fails.
  it('is the exact text the IICRC supplied', () => {
    expect(IICRC_DISCLAIMER).toBe(
      'The IICRC does not endorse any educational provider, product, offering, or service. The Institute expressly disclaims responsibility, endorsement, or warranty for third-party publications, products, certifications, or instruction. The approved status does not award IICRC Certification, only qualified continuing education hours.'
    );
  });

  // One of the 34 leaves the list in the change that records its approval, and need not return when
  // that approval is put on hold or ends. A course that was approved before may apply again.
  it('the application list holds the 34 courses not yet approved: in the catalogue, not ineligible', () => {
    const slugs = new Set(catalogue.map((c) => c.slug));
    expect(APPLICANTS).toHaveLength(34);
    const waiting = APPLICANTS.filter((s) => !EVER_APPROVED.includes(s));
    const mayBeListed = [...waiting, ...EVER_APPROVED];
    expect(waiting.filter((s) => !CEC_APPLICATION_SLUGS.includes(s))).toEqual([]);
    expect(CEC_APPLICATION_SLUGS.filter((s) => !mayBeListed.includes(s))).toEqual([]);
    expect(new Set(CEC_APPLICATION_SLUGS).size).toBe(CEC_APPLICATION_SLUGS.length);
    expect(CEC_APPLICATION_SLUGS.filter((s) => approved.includes(s))).toEqual([]);
    expect(CEC_APPLICATION_SLUGS.filter((s) => !slugs.has(s))).toEqual([]);
    expect(CEC_APPLICATION_SLUGS.filter((s) => NOT_ELIGIBLE.includes(s))).toEqual([]);
  });

  it('shows on every approved and applied course page, before the first enrol button', () => {
    expect(getApprovedCecSlugs().sort()).toEqual(approved);
    for (const slug of [...approved, ...CEC_APPLICATION_SLUGS]) {
      const html = renderCoursePage(slug);
      expect(html, slug).toContain(IICRC_DISCLAIMER);
      expect(html.indexOf(IICRC_DISCLAIMER), slug).toBeLessThan(html.indexOf('ENROL-BUTTON'));
    }
  });

  it('never shows on any other course', () => {
    const others = catalogue
      .map((c) => c.slug)
      .filter((s) => !approved.includes(s) && !CEC_APPLICATION_SLUGS.includes(s) && !running(s));
    expect(others).toEqual(expect.arrayContaining(NOT_ELIGIBLE));
    for (const slug of [...others, 'a-course-nobody-listed', '']) {
      expect(renderCoursePage(slug), slug).not.toMatch(/iicrc/i);
      expect(disclaimer(slug), slug).toBe('');
    }
  });

  // Expected from the dates in the register, not from the reader the component uses.
  it('says a course is not approved exactly when no approval of it is running', () => {
    for (const slug of [...approved, ...CEC_APPLICATION_SLUGS]) {
      expect(disclaimer(slug).includes(NOT_APPROVED), slug).toBe(!running(slug));
    }
  });

  it('every screen that can enrol a learner renders it above its enrol button', () => {
    const files = execFileSync('git', ['grep', '-l', '<EnrolButton', '--', 'app', 'src'], {
      encoding: 'utf8',
    })
      .split('\n')
      .filter((f) => f && !/\.test\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThanOrEqual(3);
    for (const file of files) {
      const src = readFileSync(file, 'utf8');
      const at = src.indexOf('<IicrcDisclaimer slug={course.slug}');
      expect(at, file).toBeGreaterThan(-1);
      expect(at, file).toBeLessThan(src.indexOf('<EnrolButton'));
    }
  });

  it('the learning page hands it to the course shell', () => {
    const page = readFileSync('app/(dashboard)/dashboard/learn/[slug]/page.tsx', 'utf8');
    expect(page).toContain('startNotice={<IicrcDisclaimer slug={slug}');
  });
});
