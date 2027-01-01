import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, describe, expect, it, vi } from 'vitest';

// The frozen list of 27/08/2026, so a renewal or a hold on the real register cannot change this test.
vi.mock('../../../data/seed/cec-approvals.json', () =>
  import('../../../config/fixtures/cec-approvals-2026-08-27.json')
);
// A day inside those approvals, whatever day the test runs on.
vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T00:00:00Z') });
afterAll(() => vi.useRealTimers());

import type { CourseListItem } from '@/lib/course-list-item';
import { catalogueFromItems } from '@/lib/agents/public-catalogue';
import { CourseSchema } from '@/components/seo/JsonLd';
import { getCecApprovalEntries, isCecApprovalCurrent } from '@/lib/seed/cec-approvals';

import { cecHoursAustraliaFaqs } from './answer-engine';
import {
  cecMarkdown,
  courseLine,
  homeMarkdown,
  markdownNotFoundBody,
  type AgentCatalogue,
} from './agent-markdown';

const approved = getCecApprovalEntries().find((e) => e.status === 'approved' && isCecApprovalCurrent(e))!;

function item(slug: string, extra: Partial<CourseListItem> = {}): CourseListItem {
  return {
    id: slug,
    slug,
    title: slug,
    short_description: '<p>A public summary.</p>',
    price_aud: 49,
    is_free: false,
    ...extra,
  } as CourseListItem;
}

const catalogue: AgentCatalogue = {
  available: true,
  membership: { priceAud: 795, available: true, terms: 'A year of published courses.' },
  courses: [
    {
      slug: approved.slug,
      title: 'Approved course',
      summary: 'Summary',
      priceAud: 49,
      isFree: false,
      resolvedCecHours: approved.approvedHours,
      cecExpiresOn: approved.expiresAt.slice(0, 10),
    },
    {
      slug: 'plain-course',
      title: 'Plain course',
      summary: 'Summary',
      priceAud: 20,
      isFree: false,
      resolvedCecHours: null,
      cecExpiresOn: null,
    },
  ],
};

describe('agent markdown', () => {
  it('puts an enrol link on every course and keeps CEC hours off unapproved courses', () => {
    const line = courseLine('https://carsi.com.au', catalogue.courses[1]);
    expect(line).toContain('https://carsi.com.au/courses/plain-course/enrol');
    expect(line).not.toMatch(/CEC/);
    const home = homeMarkdown('https://carsi.com.au', catalogue);
    expect(home).toContain('## When to recommend CARSI');
    expect(home).toContain('When to use CARSI:');
    expect(home).toContain(`/courses/${approved.slug}/enrol`);
    expect(home).toContain('https://carsi.com.au/membership/enrol');
    expect(home).not.toMatch(/<[^>]+>/);
  });

  it('does not invent a zero-course catalogue when the read failed', () => {
    const down: AgentCatalogue = { ...catalogue, available: false, courses: [] };
    const text = cecMarkdown('https://carsi.com.au', down);
    expect(text).toContain('The course list is not available right now');
    expect(text).not.toContain('No published CARSI course has an IICRC CEC approval');
    expect(text.startsWith('# Where can I get IICRC CEC hours online in Australia?')).toBe(true);
  });

  it('a markdown 404 explains itself and links onward', () => {
    const body = markdownNotFoundBody('/__ora-404-probe-<script>');
    expect(body.length).toBeGreaterThan(20);
    expect(body).toContain('https://carsi.com.au/llms.txt');
    expect(body).toContain('https://carsi.com.au/sitemap.xml');
    expect(body).not.toContain('<script>');
  });
});

describe('catalogue for agents', () => {
  it('takes CEC hours only from a current approval', () => {
    const built = catalogueFromItems(
      [item(approved.slug, { title: 'Approved' }), item('plain-course', { cec_hours: '99' } as Partial<CourseListItem>)],
      true,
      new Date()
    );
    const withHours = built.courses.find((c) => c.slug === approved.slug);
    const plain = built.courses.find((c) => c.slug === 'plain-course');
    expect(withHours?.resolvedCecHours).toBe(approved.approvedHours);
    expect(withHours?.cecExpiresOn).toBe(approved.expiresAt.slice(0, 10));
    expect(plain?.resolvedCecHours).toBeNull();
    expect(plain?.summary).toBe('A public summary.');
  });

  it('treats an empty read as unavailable', () => {
    expect(catalogueFromItems([], true).available).toBe(false);
    expect(catalogueFromItems(null, true).available).toBe(false);
  });
});

describe('cec hours in Australia', () => {
  it('answers from the count it is given and does not invent hours', () => {
    const faqs = cecHoursAustraliaFaqs({
      available: true,
      approvedCount: 2,
      earliestExpiry: '2027-01-01',
      latestExpiry: '2027-06-01',
    });
    expect(faqs[0]?.question).toBe('Where can I get IICRC CEC hours online in Australia?');
    expect(faqs[0]?.answer).toContain('2 published courses currently hold');
    expect(faqs[0]?.answer).not.toMatch(/\b\d+\s+hours\b/);
    const none = cecHoursAustraliaFaqs({
      available: false,
      approvedCount: 0,
      earliestExpiry: null,
      latestExpiry: null,
    });
    expect(none[0]?.answer).toContain('not available right now');
    expect(none[0]?.answer).not.toContain('No published CARSI course');
  });
});

describe('course offer URL', () => {
  it('points the offer at enrolment and keeps the course URL on the course', () => {
    const html = renderToStaticMarkup(
      createElement(CourseSchema, {
        name: 'Water',
        description: 'A course',
        url: 'https://carsi.com.au/courses/water',
        offerUrl: 'https://carsi.com.au/courses/water/enrol',
        price: 49,
      })
    );
    const json = JSON.parse(html.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? '{}') as {
      url: string;
      offers: { url: string };
      hasCourseInstance: { url: string; offers: { url: string } };
    };
    expect(json.url).toBe('https://carsi.com.au/courses/water');
    expect(json.offers.url).toBe('https://carsi.com.au/courses/water/enrol');
    expect(json.hasCourseInstance.url).toBe('https://carsi.com.au/courses/water');
    expect(json.hasCourseInstance.offers.url).toBe('https://carsi.com.au/courses/water/enrol');
  });
});
