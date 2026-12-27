import type { ComponentProps } from 'react';

import { NextRequest } from 'next/server';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * One enrolment row, every place that states its credit. Each case puts a row in a stand-in
 * database and calls the real routes and services, so a query that leaves out a date, or a page
 * that works out its own hours, shows up as a disagreement. Only the database, the session, the
 * PDF rasteriser, the file store and the mail sender are replaced.
 */

type Row = Record<string, unknown>;

const h = vi.hoisted(() => ({
  register: { version: 1, approvals: [] as Record<string, unknown>[] },
  enrolment: {} as Record<string, unknown>,
  submission: null as Record<string, unknown> | null,
  certificates: [] as Record<string, unknown>[],
  emails: [] as { subject: string; text: string; html: string }[],
}));

vi.mock('../../../data/seed/cec-approvals.json', () => ({ default: h.register }));

vi.mock('@/lib/prisma', () => {
  /** Returns only the columns a query selects, as the database would. */
  const pick = (row: Row, args?: { select?: Row }) =>
    args?.select ? Object.fromEntries(Object.keys(args.select).map((k) => [k, row[k]])) : row;
  const submissionRow = (args?: { include?: { enrollment?: { select?: Row } } }) =>
    h.submission && {
      ...h.submission,
      student: h.enrolment.student,
      course: h.enrolment.course,
      enrollment: pick(h.enrolment, args?.include?.enrollment),
      communications: [],
      notes: [],
    };
  const enrolmentIfCompleted = async (args?: { select?: Row }) => pick(h.enrolment, args);
  return {
    prisma: {
      lmsUser: {
        findUnique: async () => ({ ...(h.enrolment.student as Row), onboarding: null }),
        update: async () => ({}),
      },
      lmsCourse: { findUnique: async () => h.enrolment.course, findMany: async () => [] },
      lmsQuiz: { findMany: async () => [{ id: 'quiz' }] },
      lmsQuizAttempt: { findMany: async () => [{ quizId: 'quiz' }] },
      lmsPracticalAssessment: { findMany: async () => [] },
      lmsLessonProgress: {
        count: async () => 1,
        findMany: async () => [
          {
            lessonId: 'lesson',
            completed: true,
            completedAt: h.enrolment.completedAt,
            lastAccessedAt: h.enrolment.completedAt,
          },
        ],
      },
      lmsEnrollment: {
        findUnique: enrolmentIfCompleted,
        findFirst: enrolmentIfCompleted,
        findMany: async (args?: { select?: Row }) => [pick(h.enrolment, args)],
        update: async () => h.enrolment,
        updateMany: async () => ({ count: 0 }),
      },
      lmsIicrcCecSubmission: {
        findUnique: async (args?: { include?: { enrollment?: { select?: Row } } }) =>
          submissionRow(args),
        findMany: async (args?: { include?: { enrollment?: { select?: Row } } }) =>
          h.submission ? [submissionRow(args)] : [],
        create: async ({ data }: { data: Row }) => (h.submission = data),
        update: async ({ data }: { data: Row }) => (h.submission = { ...h.submission, ...data }),
      },
      lmsIicrcCecCommunication: { create: async () => ({ id: 'c' }), groupBy: async () => [] },
      $queryRaw: async () => [
        { id: 'enrolment', studentId: 'learner', courseId: 'course', status: 'completed' },
      ],
      async $transaction(fn: (tx: unknown) => Promise<unknown>) {
        return fn(this);
      },
    },
  };
});
vi.mock('@/lib/server/auth-from-request', () => ({
  getSessionClaimsFromRequest: async () => ({ sub: 'learner' }),
}));
vi.mock('@/lib/admin/admin-session', () => ({
  getAdminSessionOrNull: async () => ({ email: 'admin@example.com' }),
}));
vi.mock('@/lib/certificate/render-certificate-png', () => ({
  renderCertificatePng: async (input: Record<string, unknown>) => {
    h.certificates.push(input);
    return Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
  },
}));
vi.mock('@/lib/server/cloudinary-upload', () => ({
  isCloudinaryConfigured: () => true,
  uploadCertificatePdfToCloudinary: async () => ({ url: 'https://files.invalid/certificate.pdf' }),
}));
vi.mock('@/lib/server/email', () => ({
  isEmailConfigured: () => true,
  sendEmail: async (mail: { subject: string; text: string; html: string }) => {
    h.emails.push(mail);
    return { sent: true, messageId: 'm' };
  },
}));

import { GET as adminCertificate } from '../../../app/api/admin/enrollments/[enrollmentId]/certificate/route';
import { GET as myCredentials } from '../../../app/api/lms/credentials/me/route';
import { GET as learnerCertificate } from '../../../app/api/lms/enrollments/[enrollmentId]/certificate/route';
import { mapUserToAdminProgress } from '@/lib/admin/admin-user-progress';
import { CertificateArt } from '@/lib/certificate/CertificateArt';
import type { CecApprovalEntry } from '@/lib/seed/cec-approvals';
import { getPublicCredentialJson, getPublicCredentialPdfBuffer } from './credential-public';
import { retryIicrcCecSubmission, listIicrcCecSubmissionsForAdmin } from './iicrc-cec-submission';
import {
  getRenewalSubmissionDetail,
  listRenewalSubmissionsForStudent,
} from './iicrc-renewal-communication';
import { getLearnerDashboardSummary } from './learner-dashboard-data';
import { getProofPackPayloadForStudent } from './proof-pack';
import { getRenewalSummaryForStudent, getRenewalYearRecapForStudent } from './renewal-summary';

const ID = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2027-03-15T12:00:00Z');
const SLUG = 'course-x';

const FIRST = {
  approvedHours: 1,
  approvedAt: '2024-01-18',
  expiresAt: '2027-01-18',
  iicrcReference: 'first',
};
const original: CecApprovalEntry = { slug: SLUG, status: 'approved', ...FIRST };
const pendingRenewal: CecApprovalEntry = {
  slug: SLUG,
  status: 'submitted',
  approvedHours: null,
  priorPeriods: [FIRST],
};
/** Renewed three weeks late, with more hours: the hardest case to get right. */
const renewedLate: CecApprovalEntry = {
  slug: SLUG,
  status: 'approved',
  approvedHours: 2,
  approvedAt: '2027-02-08',
  expiresAt: '2030-02-08',
  iicrcReference: 'second',
  priorPeriods: [FIRST],
};

function enrol(entry: CecApprovalEntry, first: string | null, latest: string) {
  h.register.approvals = [entry as unknown as Row];
  h.enrolment = {
    id: ID,
    studentId: 'learner',
    courseId: 'course',
    status: 'completed',
    paymentReference: null,
    enrolledAt: new Date('2022-01-01T12:00:00Z'),
    lastAccessedLessonId: null,
    firstCompletedAt: first && new Date(first),
    completedAt: new Date(latest),
    certificateIssuedAt: new Date('2027-03-01T12:00:00Z'),
    student: {
      id: 'learner',
      email: 'jane@example.com',
      fullName: 'Jane Smith',
      iicrcMemberNumber: '12345',
      iicrcExpiryDate: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    course: {
      id: 'course',
      slug: SLUG,
      title: 'Course title',
      iicrcDiscipline: null,
      cecHours: 14,
      status: 'published',
      isPublished: true,
      modules: [{ lessons: [{ id: 'lesson', title: 'Lesson' }] }],
    },
  };
  h.submission = {
    id: 'submission',
    enrollmentId: ID,
    studentId: 'learner',
    courseId: 'course',
    status: 'failed',
    renewalStatus: 'failed',
    recipientEmail: 'renewals@example.invalid',
    createdAt: NOW,
    updatedAt: NOW,
  };
}

const request = (path: string) => new NextRequest(`https://carsi.com.au${path}`);
const params = { params: Promise.resolve({ enrollmentId: ID }) };

/** What a printed certificate says: its completion date and its CEC hours (0 when it states none). */
function printed(input: Row | undefined) {
  const text = renderToStaticMarkup(
    <CertificateArt
      logoSrc="data:,"
      {...(input as Omit<ComponentProps<typeof CertificateArt>, 'logoSrc'>)}
    />
  ).replace(/<[^>]+>/g, ' ');
  return {
    hours: Number(text.match(/(\d+) IICRC CEC hour/)?.[1] ?? 0),
    date: input?.completedDate,
  };
}

async function certificateFrom(make: () => Promise<unknown>) {
  h.certificates.length = 0;
  await make();
  expect(h.certificates).toHaveLength(1);
  return printed(h.certificates[0]);
}

const day = (iso: string | null | undefined) =>
  iso &&
  new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });

/** Every surface that is, or summarises, a certificate the learner holds. */
async function certificateSurfaces() {
  const json = await getPublicCredentialJson(ID, 'https://carsi.com.au');
  const mine = (await (await myCredentials(request('/api/lms/credentials/me'))).json())[0];
  const pack = (await getProofPackPayloadForStudent('learner', 'https://carsi.com.au'))!;
  const dashboard = (await getLearnerDashboardSummary('learner'))!;
  return {
    learnerDownload: await certificateFrom(async () => {
      expect((await learnerCertificate(request('/certificate'), params)).status).toBe(200);
    }),
    adminDownload: await certificateFrom(async () => {
      const res = await adminCertificate(request('/certificate?studentId=learner'), params);
      expect(res.status).toBe(200);
    }),
    publicDownload: await certificateFrom(() => getPublicCredentialPdfBuffer(ID)),
    verifyPage: { hours: json!.cec_hours, date: day(json!.completed_at) },
    verifyWording: {
      hours: Number(json!.certificate_wording.cecCreditsValue?.match(/^\d+/)?.[0] ?? 0),
      date: day(json!.completed_at),
    },
    credentialList: { hours: mine.cec_hours, date: day(mine.completed_date) },
    trainingRecord: {
      hours: pack.credentials[0].cec_hours ?? 0,
      date: day(pack.credentials[0].completed_date),
    },
    dashboardCourse: {
      hours: dashboard.enrollments[0].cec_hours ?? 0,
      date: day(dashboard.enrollments[0].completed_at),
    },
    dashboardTotal: {
      hours: dashboard.cecHoursFromCompleted,
      date: day(dashboard.enrollments[0].completed_at),
    },
  };
}

/** Every surface that counts hours toward an IICRC renewal, for staff, learners and reminders. */
async function claimSurfaces() {
  const admin = mapUserToAdminProgress(
    { id: 'learner', ...(h.enrolment.student as Row) } as never,
    [h.enrolment] as never,
    new Map(),
    new Map(),
    null
  );
  return {
    renewalSummary: (await getRenewalSummaryForStudent('learner'))!.cec_earned_lifetime,
    adminLearnerPage: admin.enrollments[0].resolvedCecHours ?? 0,
    adminSubmissionList: (await listIicrcCecSubmissionsForAdmin())[0].cec_hours ?? 0,
    adminSubmission: (await getRenewalSubmissionDetail('submission'))!.cec_hours ?? 0,
    learnerSubmissions: (await listRenewalSubmissionsForStudent('learner'))[0].cec_hours ?? 0,
  };
}

/** Retries the IICRC submission and reports what was sent. */
async function submit() {
  h.emails.length = 0;
  h.certificates.length = 0;
  const { status } = await retryIicrcCecSubmission('submission');
  const mail = h.emails[0]?.text;
  return {
    status,
    hours: mail ? Number(mail.match(/CEC hours: (\d+)/)?.[1]) : null,
    date: mail?.match(/Completion date: (.*)/)?.[1] ?? null,
    again: mail?.match(/Completed again: (.*)/)?.[1] ?? null,
    attached: h.certificates[0] ? printed(h.certificates[0]) : null,
  };
}

const all = <T,>(surfaces: Record<string, unknown>, value: T) =>
  Object.fromEntries(Object.keys(surfaces).map((k) => [k, value]));

describe('every surface states the same credit, from the same date', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
    vi.stubEnv('DATABASE_URL', 'postgresql://synthetic.invalid/test');
    vi.stubEnv('NEXT_PUBLIC_API_URL', '');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  const JAN_17 = '2027-01-17T12:00:00Z';
  const JAN_19 = '2027-01-19T12:00:00Z';

  it.each([
    ['finished in the window', original, null, JAN_17, 1, '17 January 2027'],
    ['finished again after it lapsed', original, JAN_17, JAN_19, 1, '17 January 2027'],
    ['finished after it lapsed', original, JAN_19, JAN_19, 0, '19 January 2027'],
    [
      'finished in the window, renewal pending',
      pendingRenewal,
      JAN_17,
      JAN_19,
      1,
      '17 January 2027',
    ],
    [
      'finished in the old window, since renewed',
      renewedLate,
      JAN_17,
      JAN_17,
      1,
      '17 January 2027',
    ],
    ['finished in the gap', renewedLate, JAN_19, JAN_19, 0, '19 January 2027'],
    [
      'finished in the gap, again after renewal',
      renewedLate,
      JAN_19,
      '2027-03-02T12:00:00Z',
      0,
      '19 January 2027',
    ],
    ['finished under the renewal', renewedLate, null, '2027-03-02T12:00:00Z', 2, '2 March 2027'],
  ] as const)('%s', async (_name, entry, first, latest, hours, date) => {
    enrol(entry, first, latest);
    const certificates = await certificateSurfaces();
    expect(certificates).toEqual(all(certificates, { hours, date }));
    const claims = await claimSurfaces();
    expect(claims).toEqual(all(claims, hours));

    const sent = await submit();
    if (hours > 0) {
      expect(sent).toEqual({
        status: 'sent',
        hours,
        date,
        again: first && first !== latest ? day(latest) : null,
        attached: { hours, date },
      });
      expect(h.submission).toMatchObject({ status: 'sent', cecHours: hours });
    } else {
      expect(sent).toMatchObject({ status: 'skipped', hours: null, attached: null });
      expect(h.submission).toMatchObject({
        status: 'skipped',
        failureReason: 'course_not_cec_eligible',
        cecHours: null,
      });
    }
  });

  it('a completion before the register keeps its certificate and is never claimed', async () => {
    enrol(original, null, '2023-01-01T12:00:00Z');
    const certificates = await certificateSurfaces();
    expect(certificates).toEqual(all(certificates, { hours: 1, date: '1 January 2023' }));
    const claims = await claimSurfaces();
    expect(claims).toEqual(all(claims, 0));
    expect(await submit()).toMatchObject({ status: 'skipped', hours: null });
    expect(h.emails).toEqual([]);
  });

  it('a later completion is labelled as one on the verify page and training record', async () => {
    enrol(original, JAN_17, JAN_19);
    const json = await getPublicCredentialJson(ID, 'https://carsi.com.au');
    expect(json).toMatchObject({ completed_again_at: '2027-01-19T12:00:00.000Z' });
    const pack = await getProofPackPayloadForStudent('learner', 'https://carsi.com.au');
    expect(pack!.credentials[0]).toMatchObject({ completed_again_date: '2027-01-19' });
  });

  it.each([
    // The year runs back from NOW: the first completion is outside it, the second inside.
    ['finished again this year', '2026-02-01T12:00:00Z', '2026-06-01T12:00:00Z', 0, 0],
    ['finished again after the lapse', JAN_17, JAN_19, 1, 1],
  ])(
    'the yearly reminder dates a course by its first completion: %s',
    async (_n, first, again, courses, hours) => {
      enrol(original, first, again);
      const recap = await getRenewalYearRecapForStudent('learner', NOW);
      expect(recap).toMatchObject({ coursesCompleted: courses, approvedCecHours: hours });
    }
  );
});
