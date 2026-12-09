import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CourseListItem } from '@/lib/course-list-item';
import { getCecApprovalEntries, isCecApprovalCurrent } from '@/lib/seed/cec-approvals';

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    createElement('a', { href }, children),
}));

const readDatabase = vi.fn<() => Promise<CourseListItem[]>>();
vi.mock('@/lib/server/public-courses-list', () => ({
  getPublishedCourseListItemsFromDatabase: () => readDatabase(),
}));

import IicrcCecHoursAustraliaPage from '../../../app/(public)/iicrc-cec-hours-online-australia/page';

const UNAVAILABLE = 'The list is not available right now.';

const approved = getCecApprovalEntries().find(
  (e) => e.status === 'approved' && isCecApprovalCurrent(e)
)!;

async function renderPage(): Promise<string> {
  return renderToStaticMarkup(await IicrcCecHoursAustraliaPage());
}

function jsonLdTypes(html: string): string[] {
  return Array.from(
    html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),
    (m) => (JSON.parse(m[1]) as { '@type': string })['@type']
  );
}

describe('/iicrc-cec-hours-online-australia', () => {
  beforeEach(() => {
    vi.stubEnv('DATABASE_URL', 'postgres://test');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('backend down')))
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    readDatabase.mockReset();
  });

  it('says the list is unavailable and emits no course or FAQ schema when the read fails', async () => {
    readDatabase.mockRejectedValue(new Error('db down'));
    const html = await renderPage();
    expect(html).toContain('Where can I get IICRC CEC hours online in Australia?');
    expect(html).toContain(UNAVAILABLE);
    const types = jsonLdTypes(html);
    expect(types).not.toContain('ItemList');
    expect(types).not.toContain('FAQPage');
  });

  it('lists the approved course, its enrol link and the FAQ when the read works', async () => {
    readDatabase.mockResolvedValue([
      {
        id: 'c1',
        slug: approved.slug,
        title: 'An approved course',
        short_description: 'Approved.',
        price_aud: 49,
        is_free: false,
      } as unknown as CourseListItem,
    ]);
    const html = await renderPage();
    expect(html).toContain('An approved course');
    expect(html).toContain(`/courses/${approved.slug}/enrol`);
    expect(html).toContain(String(approved.approvedHours));
    const types = jsonLdTypes(html);
    expect(types).toContain('ItemList');
    expect(types).toContain('FAQPage');
    expect(html).toContain('Where can I get IICRC CEC hours online in Australia?');
  });
});
