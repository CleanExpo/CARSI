// @vitest-environment jsdom
/**
 * GP-748 (founder ruling 21/11/2026, "Drop IICRC entirely"): a course that is not CEC-approved
 * in data/seed/cec-approvals.json must not name the IICRC anywhere on its page, not even
 * "not an IICRC certification". Only an approved course keeps the GP-704 disclaimer.
 *
 * Covered: the credential paragraph and every other text CoursePublicDetail renders, the Course
 * JSON-LD credential, the learning outcomes, and the page wiring (the page must compute the flag
 * from the registry and pass it to both components). Each non-approved catalogue course is
 * rendered, so a template that names the IICRC unconditionally fails here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/components/lms/EnrolButton', () => ({ EnrolButton: () => null }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/courses/x',
  useRouter: () => ({ push: () => undefined }),
  useSearchParams: () => new URLSearchParams(),
}));

import { CoursePublicDetail } from '@/components/lms/CoursePublicDetail';
import { CourseSchema, CREDENTIAL_DISCLAIMER } from '@/components/seo/JsonLd';
import { getDesignationForCourseSlug } from '@/lib/designations/registry';
import { getCourseAudienceItems } from '@/lib/lms/course-audience';
import { IICRC_DISCLAIMER } from '@/lib/iicrc/approved-wording';
import { isCecApplicationCourse } from '@/lib/iicrc/cec-application-courses';
import { isCecApprovedCourse } from '@/lib/seed/cec-approvals';
import { APPLICANTS, ORIGINAL_APPROVED, RECORDED_APPROVED } from '@/test-utils/cec-register.mjs';

import { getCourseLearningOutcomes } from './course-credential-copy';

const REPO = join(__dirname, '..', '..', '..');
const catalogue = JSON.parse(readFileSync(join(REPO, 'data/seed/courses-catalog.json'), 'utf8')) as {
  courses: { slug: string; title: string }[];
};
const approved = new Set(RECORDED_APPROVED);
const nonApproved = catalogue.courses.filter((c) => !approved.has(c.slug));
const anApproved = catalogue.courses.find((c) => approved.has(c.slug));

function renderPage(slug: string, title: string, cecApproved: boolean, cecHours: string | null = null): string {
  const designation = getDesignationForCourseSlug(slug);
  const course = { slug, title, price_aud: '29', is_free: false, cec_hours: cecHours, thumbnailUrl: null };
  const page = renderToStaticMarkup(
    createElement(CoursePublicDetail, {
      course,
      designation,
      priceLabel: '$29',
      priceNum: 29,
      learningOutcomes: getCourseLearningOutcomes(course, designation, cecApproved),
      audienceItems: getCourseAudienceItems(course, designation),
      cecApproved,
    })
  );
  const schema = renderToStaticMarkup(
    createElement(CourseSchema, {
      name: title,
      description: 'A CARSI course.',
      url: `https://carsi.com.au/courses/${slug}`,
      credentialAwarded: designation?.name ?? 'CARSI credential',
      cecApproved,
    })
  );
  return `${page}\n${schema}`;
}

/**
 * DECISIONS #63 (19/12/2026) lets a course CARSI is applying for carry the disclaimer box: the
 * IICRC's own text and the line saying the course is not approved. Each allowed string must be
 * there and is removed once, so anything else that names the IICRC still fails.
 */
function withoutDisclaimer(slug: string, html: string): string {
  if (!isCecApplicationCourse(slug)) return html;
  return [
    'aria-label="IICRC disclaimer"',
    'This course is not currently approved for IICRC CECs.',
    IICRC_DISCLAIMER,
  ].reduce((text, allowed) => {
    expect(text, slug).toContain(allowed);
    return text.replace(allowed, '');
  }, html);
}

describe('course page credential wording (GP-748)', () => {
  it('reads the real registry and catalogue (scope floor)', () => {
    // The page asks isCecApprovedCourse, so its answer for every course is compared with the file.
    const said = catalogue.courses.map((c) => c.slug).filter((s) => isCecApprovedCourse(s));
    expect(said.sort()).toEqual(RECORDED_APPROVED);
    // These are neither on the founder's list nor put forward, so no approval can ever remove them.
    const never = catalogue.courses
      .map((c) => c.slug)
      .filter((s) => ![...ORIGINAL_APPROVED, ...APPLICANTS].includes(s));
    expect(catalogue.courses.length).toBeGreaterThanOrEqual(80);
    expect(never.length).toBeGreaterThan(0);
    expect(nonApproved.map((c) => c.slug)).toEqual(expect.arrayContaining(never));
    expect(isCecApprovedCourse(null)).toBe(false);
  });

  it('every non-approved catalogue course renders a page and JSON-LD with no IICRC beyond the #63 disclaimer', () => {
    for (const c of nonApproved) {
      const html = renderPage(c.slug, c.title, isCecApprovedCourse(c.slug));
      expect(withoutDisclaimer(c.slug, html), c.slug).not.toMatch(/iicrc/i);
      expect(html, c.slug).toContain('A CARSI course and a CARSI-issued credential.');
    }
  });

  it('a CEC-approved course keeps the GP-704 disclaimer on the page and in the JSON-LD', () => {
    expect(anApproved).toBeDefined();
    const html = renderPage(anApproved!.slug, anApproved!.title, true);
    expect(html).toContain('not an IICRC certification');
    expect(html).toContain(CREDENTIAL_DISCLAIMER);
  });

  it('the learning outcomes name the IICRC only for an approved course', () => {
    expect(getCourseLearningOutcomes({ cec_hours: null }, null, false).join(' ')).not.toMatch(/iicrc/i);
    expect(getCourseLearningOutcomes({ cec_hours: null }, null).join(' ')).not.toMatch(/iicrc/i);
    expect(getCourseLearningOutcomes({ cec_hours: null }, null, true).join(' ')).toMatch(/not an IICRC certification/);
  });

  // PR #1205 review: the approval flag, not the presence of `cec_hours`, decides every IICRC line.
  // The page sanitises hours upstream today; these pin the helpers so they hold on their own.
  it('CEC hours on a non-approved course name no IICRC, in the outcomes or anywhere on the page', () => {
    // Hours held in a variable: check:iicrc-compliance blocks a literal numbered CEC claim in source.
    const hours = '2';
    expect(getCourseLearningOutcomes({ cec_hours: hours }, null, false).join(' ')).not.toMatch(/iicrc|CEC/i);
    expect(getCourseLearningOutcomes({ cec_hours: hours }, null).join(' ')).not.toMatch(/iicrc|CEC/i);
    expect(getCourseLearningOutcomes({ cec_hours: hours }, null, true).join(' ')).toContain(`Earn ${hours} IICRC Continuing Education Credits`);
    const plain = nonApproved[0];
    const html = renderPage(plain.slug, plain.title, false, hours);
    expect(withoutDisclaimer(plain.slug, html)).not.toMatch(/iicrc/i);
    const html2 = renderPage(anApproved!.slug, anApproved!.title, true, hours);
    expect(html2).toContain(`Earns ${hours} IICRC CEC hours`);
  });

  it('the course page computes the flag from the registry and passes it to both components', () => {
    const src = readFileSync(join(REPO, 'app/(public)/courses/[slug]/page.tsx'), 'utf8');
    expect(src).toMatch(/const cecApproved = isCecApprovedCourse\(course\.slug\);/);
    expect(src.match(/cecApproved=\{cecApproved\}/g)?.length).toBe(2);
    expect(src).toMatch(/getCourseLearningOutcomes\(course, designation, cecApproved\)/);
    // No IICRC wording may live in the page template itself; it is owned by the flagged helpers.
    expect(src).not.toMatch(/not an IICRC certification|IICRC does not offer/);
  });
});
