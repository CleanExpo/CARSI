import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    lmsEnrollment: {
      findFirst: mocks.findFirst,
      findMany: mocks.findMany,
      findUnique: mocks.findUnique,
    },
    lmsUser: { findUnique: mocks.findUnique },
    lmsLessonProgress: { findMany: vi.fn().mockResolvedValue([]) },
    lmsIicrcCecSubmission: { findMany: vi.fn().mockResolvedValue([]) },
  },
}));

import { CertificateArt } from '@/lib/certificate/CertificateArt';
import {
  type CecApprovalEntry,
  getCecApprovalEntries,
  getCurrentCecApproval,
  withCurrentCecHoursOnly,
} from '@/lib/seed/cec-approvals';
import { completionCertificateDataFromEnrollment } from '@/lib/server/certificate-pdf';
import { offeredCecHours, resolveCourseCredit } from '@/lib/server/course-cec-hours';
import { getLearnerDashboardSummary } from '@/lib/server/learner-dashboard-data';

/**
 * The approvals register is dated; the certificate was not. Every test before this one ran "today",
 * while all approvals were in force, so nothing noticed that a course finished the day after its
 * approval lapsed would still print IICRC CEC hours. These tests move the date, not the clock.
 */

/** Hours one completion earned, for a certificate or for a claim toward an IICRC renewal. */
const earned = (
  use: 'certificate' | 'claim',
  slug: string,
  completedAt: Date | null,
  entries?: CecApprovalEntry[]
) =>
  resolveCourseCredit({ slug, enrollment: { firstCompletedAt: null, completedAt }, use, entries })
    .earnedHours;

const DAY = 24 * 60 * 60 * 1000;
const approvals = getCecApprovalEntries().filter((e) => e.status === 'approved');

function certificateText(slug: string, completedAt: Date, firstCompletedAt: Date | null = null) {
  const data = completionCertificateDataFromEnrollment(
    {
      id: '00000000-0000-0000-0000-000000000001',
      completedAt,
      firstCompletedAt,
      certificateIssuedAt: null,
      student: { fullName: 'Jane Smith', email: 'jane@example.com' },
      course: { title: 'Course title', slug, iicrcDiscipline: null, cecHours: 14, level: null },
    } as never,
    'https://carsi.com.au'
  );
  return renderToStaticMarkup(
    <CertificateArt
      logoSrc="data:image/png;base64,AA=="
      studentName="Jane Smith"
      courseName="Course title"
      discipline="General"
      completedDate="today"
      credentialId="00000000-0000-0000-0000-000000000001"
      courseSlug={slug}
      completedOn={data.completedOn}
    />
  );
}

function dashboardRow(slug: string, completedAt: Date) {
  return {
    id: 'enrolment',
    studentId: 'learner',
    courseId: 'course',
    status: 'completed',
    enrolledAt: new Date(0),
    lastAccessedLessonId: null,
    completedAt,
    firstCompletedAt: completedAt,
    certificateIssuedAt: null,
    course: {
      title: 'Course',
      slug,
      durationHours: null,
      thumbnailUrl: null,
      description: null,
      shortDescription: null,
      category: null,
      modules: [],
    },
  };
}

describe('a course earns the credit that was approved on the day it was finished', () => {
  beforeEach(() => {
    vi.stubEnv('DATABASE_URL', 'postgresql://synthetic.invalid/test');
  });

  it('has dated approvals to test', () => {
    expect(approvals.length).toBeGreaterThan(0);
    for (const e of approvals) expect(Date.parse(e.expiresAt ?? ''), e.slug).not.toBeNaN();
  });

  it('every approved course keeps its hours up to the last moment, and prints none after', () => {
    for (const e of approvals) {
      const lapse = Date.parse(e.expiresAt!);
      const before = certificateText(e.slug, new Date(lapse - 1));
      const after = certificateText(e.slug, new Date(lapse));
      expect(before, e.slug).toContain('IICRC CEC');
      expect(after, e.slug).not.toMatch(/IICRC|\bCECs?\b/);
    }
  });

  it('the certificate, the dashboard total and the renewal claim agree on either side of a lapse', async () => {
    for (const e of approvals) {
      for (const offset of [-DAY, 0, DAY]) {
        const at = new Date(Date.parse(e.expiresAt!) + offset);
        const expected = offset < 0 ? e.approvedHours! : 0;
        mocks.findMany.mockResolvedValue([dashboardRow(e.slug, at)]);
        const summary = await getLearnerDashboardSummary('learner');
        expect(summary?.cecHoursFromCompleted, `${e.slug} dashboard`).toBe(expected);
        expect(earned('claim', e.slug, at) ?? 0, `${e.slug} claim`).toBe(expected);
        const printed = certificateText(e.slug, at).replace(/<[^>]+>/g, ' ');
        const stated = Number(printed.match(/(\d+)\s+IICRC CEC hour/)?.[1] ?? 0);
        expect(stated, `${e.slug} certificate`).toBe(expected);
      }
    }
  });

  it('credit follows the first completion, so finishing again after a course edit changes nothing', () => {
    const e = approvals[0];
    const lapse = Date.parse(e.expiresAt!);
    const again = certificateText(e.slug, new Date(lapse + DAY), new Date(lapse - DAY));
    expect(again).toContain('IICRC CEC');
  });

  it('no completion date means no credit', () => {
    expect(earned('certificate', approvals[0].slug, null)).toBeNull();
    expect(earned('certificate', approvals[0].slug, new Date('not a date'))).toBeNull();
  });

  it('an unfinished course offers its hours only while the approval is in force', () => {
    const e = approvals[0];
    const lapse = Date.parse(e.expiresAt!);
    expect(offeredCecHours(e.slug, new Date(lapse - 1))).toBe(e.approvedHours);
    expect(offeredCecHours(e.slug, new Date(lapse))).toBeNull();
  });
});

describe('recording a renewal does not change what past learners earned', () => {
  const original: CecApprovalEntry = {
    slug: 'course-x',
    status: 'approved',
    approvedHours: 1,
    approvedAt: '2024-01-18',
    expiresAt: '2027-01-18',
    iicrcReference: 'first',
  };
  // Renewed three weeks late, with more hours: the hardest case to get right.
  const renewed: CecApprovalEntry = {
    ...original,
    approvedHours: 2,
    approvedAt: '2027-02-08',
    expiresAt: '2030-02-08',
    iicrcReference: 'second',
    priorPeriods: [
      {
        approvedHours: 1,
        approvedAt: '2024-01-18',
        expiresAt: '2027-01-18',
        iicrcReference: 'first',
      },
    ],
  };
  const hours = (entry: CecApprovalEntry, date: string) =>
    earned('certificate', 'course-x', new Date(date), [entry]);

  it('keeps the old hours for the old window, none in the gap, the new hours after', () => {
    expect(hours(original, '2026-06-01')).toBe(1);
    expect(hours(renewed, '2026-06-01')).toBe(1);
    expect(hours(renewed, '2027-01-25')).toBeNull();
    expect(hours(renewed, '2027-03-01')).toBe(2);
  });

  it('an earlier window still counts after the course leaves the approved list', () => {
    // Its hours and dates stay filled in, so only the status can stop them counting.
    const lapsed: CecApprovalEntry = { ...renewed, status: 'submitted' };
    expect(hours(lapsed, '2026-06-01')).toBe(1);
    expect(hours(lapsed, '2027-03-01')).toBeNull();
  });

  it('a completion before the first window keeps its certificate but is not counted as approved', () => {
    expect(hours(renewed, '2023-06-01')).toBe(1);
    expect(earned('claim', 'course-x', new Date('2023-06-01'), [renewed])).toBeNull();
  });

  it('a course approved for the first time gives nothing to people who finished before', () => {
    const newlyApproved: CecApprovalEntry = {
      slug: 'course-x',
      status: 'approved',
      approvedHours: 1,
      approvedAt: '2027-02-08',
      expiresAt: '2030-02-08',
      iicrcReference: 'NEW',
    };
    expect(hours(newlyApproved, '2027-02-07')).toBeNull();
    expect(hours(newlyApproved, '2027-02-08')).toBe(1);
  });

  it('every approval on the original list still covers the certificates from before it', () => {
    for (const e of approvals) {
      const before = new Date(Date.parse(e.approvedAt!) - DAY);
      expect(earned('certificate', e.slug, before), e.slug).toBe(e.approvedHours);
    }
  });

  it.each([
    ['before the old approval ends', '2027-01-17', 1],
    ['in the gap between approvals', '2027-01-19', null],
    ['once the renewal starts, with its new hours', '2027-02-08', 2],
    ['after the renewal lapses', '2030-02-08', null],
  ])('offers an unfinished learner what finishing that day would earn: %s', (_n, date, offer) => {
    const now = new Date(date);
    const open = resolveCourseCredit({
      slug: 'course-x',
      enrollment: { firstCompletedAt: null, completedAt: null },
      use: 'claim',
      now,
      entries: [renewed],
    });
    expect(open.offeredHours).toBe(offer);
    expect(open.earnedHours).toBeNull();
    // Finishing that day earns exactly what was offered, and the course page advertises the same.
    expect(earned('claim', 'course-x', now, [renewed])).toBe(offer);
    expect(getCurrentCecApproval('course-x', now, [renewed])?.approvedHours ?? null).toBe(offer);
    const page = withCurrentCecHoursOnly({ slug: 'course-x', cec_hours: '2' }, now, [renewed]);
    expect(page.cec_hours).toBe(offer === null ? null : String(offer));
  });
});
