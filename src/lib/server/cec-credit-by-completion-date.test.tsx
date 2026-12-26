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
  cecHoursApprovedAt,
  certificateCecHoursAt,
  getCecApprovalEntries,
} from '@/lib/seed/cec-approvals';
import { completionCertificateDataFromEnrollment } from '@/lib/server/certificate-pdf';
import { resolveEnrollmentCecHours } from '@/lib/server/course-cec-hours';
import { getLearnerDashboardSummary } from '@/lib/server/learner-dashboard-data';
import { cecHoursInForceAt } from '@/lib/server/renewal-summary';

/**
 * The approvals register is dated; the certificate was not. Every test before this one ran "today",
 * while all approvals were in force, so nothing noticed that a course finished the day after its
 * approval lapsed would still print IICRC CEC hours. These tests move the date, not the clock.
 */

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
      cecCreditDate={data.cecCreditDate}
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

  it('the certificate, the dashboard total and the renewal recap agree on either side of a lapse', async () => {
    for (const e of approvals) {
      for (const offset of [-DAY, 0, DAY]) {
        const at = new Date(Date.parse(e.expiresAt!) + offset);
        const expected = offset < 0 ? e.approvedHours! : 0;
        mocks.findMany.mockResolvedValue([dashboardRow(e.slug, at)]);
        const summary = await getLearnerDashboardSummary('learner');
        expect(summary?.cecHoursFromCompleted, `${e.slug} dashboard`).toBe(expected);
        expect(cecHoursInForceAt(e.slug, at), `${e.slug} recap`).toBe(expected);
        expect(certificateCecHoursAt(e.slug, at) ?? 0, `${e.slug} certificate`).toBe(expected);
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
    expect(certificateCecHoursAt(approvals[0].slug, null)).toBeNull();
    expect(certificateCecHoursAt(approvals[0].slug, new Date('not a date'))).toBeNull();
  });

  it('an unfinished course offers its hours only while the approval is in force', () => {
    const e = approvals[0];
    const lapse = Date.parse(e.expiresAt!);
    const open = { firstCompletedAt: null, completedAt: null };
    expect(resolveEnrollmentCecHours(e.slug, open, new Date(lapse - 1))).toBe(e.approvedHours);
    expect(resolveEnrollmentCecHours(e.slug, open, new Date(lapse))).toBeNull();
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
    certificateCecHoursAt('course-x', new Date(date), [entry]);

  it('keeps the old hours for the old window, none in the gap, the new hours after', () => {
    expect(hours(original, '2026-06-01')).toBe(1);
    expect(hours(renewed, '2026-06-01')).toBe(1);
    expect(hours(renewed, '2027-01-25')).toBeNull();
    expect(hours(renewed, '2027-03-01')).toBe(2);
  });

  it('an earlier window still counts after the course leaves the approved list', () => {
    const lapsed: CecApprovalEntry = { ...renewed, status: 'submitted', approvedHours: null };
    expect(hours(lapsed, '2026-06-01')).toBe(1);
    expect(hours(lapsed, '2027-03-01')).toBeNull();
  });

  it('a completion before the first window keeps its certificate but is not counted as approved', () => {
    expect(hours(renewed, '2023-06-01')).toBe(1);
    expect(cecHoursApprovedAt('course-x', new Date('2023-06-01'), [renewed])).toBeNull();
  });
});

describe('the approval windows learners already finished under stay on the register', () => {
  // Counts recorded on 27/12/2026. A renewal typed over the old dates makes one of these fall.
  const BATCHES: Record<string, { expiresAt: string; courses: number }> = {
    '2024-01-18': { expiresAt: '2027-01-18', courses: 16 },
    '2024-05-06': { expiresAt: '2027-05-06', courses: 10 },
    '2024-06-20': { expiresAt: '2027-06-20', courses: 7 },
    '2025-05-15': { expiresAt: '2028-05-15', courses: 5 },
  };

  it.each(Object.entries(BATCHES))('approval batch %s', (approvedAt, batch) => {
    const windows = getCecApprovalEntries().flatMap((e) => [...(e.priorPeriods ?? []), e]);
    const kept = windows.filter(
      (w) => w.approvedAt === approvedAt && w.expiresAt === batch.expiresAt
    );
    expect(kept.length).toBeGreaterThanOrEqual(batch.courses);
  });
});
