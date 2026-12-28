// @vitest-environment jsdom
import { act, type ComponentProps, type ReactElement } from 'react';

import { NextRequest } from 'next/server';
import { PDFDocument, PDFRawStream, decodePDFRawStream } from 'pdf-lib';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * One enrolment row, every place that states its credit. Each case puts a row in a stand-in
 * database and calls the real routes and services, so a query that leaves out a date, or a page
 * that works out its own hours, shows up as a disagreement. Only the database, the session, the
 * PDF rasteriser, the file store and the mail sender are replaced. What a surface prints is read
 * from the rendered page or the decoded PDF, not from the data behind it.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Row = Record<string, unknown>;

// jsdom swaps in its own Uint8Array, which Node's Buffer is not one of, so pdf-lib refuses a Buffer.
vi.hoisted(() => {
  globalThis.Uint8Array = Object.getPrototypeOf(Buffer);
});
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
        findMany: async (args?: { select?: Row }) => [pick(h.enrolment.student as Row, args)],
        update: async () => ({}),
      },
      lmsTeamMember: {
        findMany: async () => [{ userId: 'learner', role: 'member', user: h.enrolment.student }],
      },
      lmsModule: { findMany: async () => [] },
      lmsCourse: { findUnique: async () => h.enrolment.course, findMany: async () => [] },
      lmsQuiz: { findMany: async () => [{ id: 'quiz' }] },
      lmsQuizAttempt: { findMany: async () => [{ quizId: 'quiz' }] },
      lmsPracticalAssessment: { findMany: async () => [] },
      lmsLessonProgress: {
        groupBy: async () => [],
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
        update: async ({ data }: { data: Row }) => Object.assign(h.enrolment, data),
        /** Keeps what is written, and only when every condition matches, as the database would. */
        updateMany: async ({ where, data }: { where: Row; data: Row }) => {
          const matches = Object.entries(where).every(([k, v]) => h.enrolment[k] === v);
          if (matches) Object.assign(h.enrolment, data);
          return { count: matches ? 1 : 0 };
        },
      },
      lmsIicrcCecSubmission: {
        findUnique: async (args?: { include?: { enrollment?: { select?: Row } } }) =>
          submissionRow(args),
        findMany: async (args?: { include?: { enrollment?: { select?: Row } } }) =>
          h.submission ? [submissionRow(args)] : [],
        create: async ({ data }: { data: Row }) => (h.submission = data),
        updateMany: async ({ where, data }: { where: Row; data: Row }) => {
          const status = h.submission?.status as string;
          const allowed = (rule: unknown) =>
            typeof rule === 'string'
              ? rule === status
              : !(rule as { notIn: string[] }).notIn.includes(status);
          const rules = where.OR ? (where.OR as Row[]).map((r) => r.status) : [where.status];
          if (!h.submission || !rules.some(allowed)) return { count: 0 };
          const written = Object.entries(data).filter(([, v]) => v !== undefined);
          h.submission = { ...h.submission, ...Object.fromEntries(written) };
          return { count: 1 };
        },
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
vi.mock('@/lib/admin/admin-checkout-payments', () => ({
  loadCheckoutPaymentsForRevenue: async () => [],
}));
vi.mock('@/lib/server/teams', () => ({
  repairAndGetTeamForUser: async () => ({ id: 'team', name: 'Team', ownerId: 'owner' }),
}));
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/users/learner',
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams('t=token'),
}));
vi.mock('@/components/auth/auth-provider', () => {
  // One object for every render, as the real provider gives: a new one each time reloads the page.
  const user = { id: 'learner' };
  return { useAuth: () => ({ user, loading: false }) };
});
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: () => {} }) }));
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

import StudentCredentialsPage from '../../../app/(dashboard)/dashboard/student/credentials/page';
import TeamRecordsPage from '../../../app/(dashboard)/dashboard/team/records/page';
import TrainingRecordPage from '../../../app/(public)/verify/training-record/page';
import { GET as adminCertificate } from '../../../app/api/admin/enrollments/[enrollmentId]/certificate/route';
import { GET as myCredentials } from '../../../app/api/lms/credentials/me/route';
import { GET as learnerCertificate } from '../../../app/api/lms/enrollments/[enrollmentId]/certificate/route';
import { AdminUserDetailClient } from '@/components/admin/AdminUserDetailClient';
import { DashboardLearningSection } from '@/components/dashboard/DashboardLearningSection';
import { CredentialVerificationPageContent } from '@/components/lms/CredentialVerificationPageContent';
import { EnrolledCourseList } from '@/components/lms/EnrolledCourseList';
import { getAdminDashboardData } from '@/lib/admin/admin-dashboard-data';
import { mapUserToAdminProgress } from '@/lib/admin/admin-user-progress';
import { CertificateArt } from '@/lib/certificate/CertificateArt';
import { type CertificateDay, formatCertificateDay } from '@/lib/certificate/certificate-day';
import type { CecApprovalEntry } from '@/lib/seed/cec-approvals';
import { resolveCourseCredit } from './course-cec-hours';
import { getPublicCredentialJson, getPublicCredentialPdfBuffer } from './credential-public';
import {
  listIicrcCecSubmissionsForAdmin,
  manualSendIicrcCecForEnrollment,
  retryIicrcCecSubmission,
} from './iicrc-cec-submission';
import {
  getRenewalSubmissionDetail,
  listRenewalSubmissionsForStudent,
} from './iicrc-renewal-communication';
import { getLearnerDashboardSummary } from './learner-dashboard-data';
import { getProofPackPayloadForStudent } from './proof-pack';
import { buildProofPackPdf } from './proof-pack-pdf';
import {
  getTeamTrainingRecordsForOwner,
  type TeamTrainingRecords,
  teamRecordsToCsv,
} from './team-records';
import { getRenewalSummaryForStudent, getRenewalYearRecapForStudent } from './renewal-summary';

const ID = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2027-03-15T12:00:00Z');
const SLUG = 'course-x';
/** Different from every completion, so a certificate that swaps its two dates is caught. */
const ISSUED = '1 March 2027';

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

/** What a printed certificate says: both its dates and its CEC hours (0 when it states none). */
function printed(input: Row | undefined) {
  const text = renderToStaticMarkup(
    <CertificateArt
      logoSrc="data:,"
      {...(input as Omit<ComponentProps<typeof CertificateArt>, 'logoSrc'>)}
    />
  )
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
  return {
    hours: cecHoursOn(text),
    date: dateAfter('Completed', text),
    issued: dateAfter('Date issued', text),
  };
}

async function certificateFrom(make: () => Promise<unknown>) {
  h.certificates.length = 0;
  await make();
  expect(h.certificates).toHaveLength(1);
  const { issued, ...rest } = printed(h.certificates[0]);
  expect(issued).toBe(ISSUED);
  return rest;
}

const readable = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** The text a reader sees on a page. */
const page = (element: ReactElement) => readable(renderToStaticMarkup(element));

/** The text of a page that fetches its own data, once `loaded` is on it. */
async function opened(element: ReactElement, responses: Record<string, unknown>, loaded: string) {
  vi.stubGlobal('fetch', async (url: string) => {
    const path = url.split('?')[0];
    return path in responses
      ? Response.json(responses[path])
      : Response.json({ detail: 'Not found' }, { status: 404 });
  });
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    await act(async () => root.render(element));
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(readable(host.innerHTML)).toContain(loaded);
    });
    return readable(host.innerHTML);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
}

/** Every text run drawn in a PDF, decoded, with wrapped lines joined. */
async function pdfText(bytes: Uint8Array) {
  const doc = await PDFDocument.load(bytes);
  const runs: string[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const stream = Buffer.from(decodePDFRawStream(obj).decode()).toString('latin1');
    for (const m of stream.matchAll(/<([0-9A-Fa-f]*)>\s*Tj/g)) {
      runs.push(Buffer.from(m[1], 'hex').toString('latin1'));
    }
  }
  return runs.join(' ').replace(/\s+/g, ' ');
}

type ProofPack = NonNullable<Awaited<ReturnType<typeof getProofPackPayloadForStudent>>>;
/** The shared training record, as the employer's page and as the PDF. */
const recordPage = (pack: ProofPack) =>
  opened(<TrainingRecordPage />, { '/api/public/proof-pack': pack }, 'Verify credential');
const recordPdf = async (pack: ProofPack) => pdfText(await buildProofPackPdf(pack));

/** The hours and completion date on the record's course line, which prints days as YYYY-MM-DD. */
function recordLine(text: string) {
  const date = text.match(/(?<!again )\bcompleted (\d{4}-\d\d-\d\d) ·/)?.[1];
  return {
    hours: Number(text.match(/CECs: (\d+) hours? · completed/)?.[1] ?? 0),
    date: date && formatCertificateDay(date as CertificateDay),
  };
}
/** The hours a certificate or certificate card states; 0 when it states none. */
const cecHoursOn = (text: string) => Number(text.match(/(\d+) IICRC CEC hour/)?.[1] ?? 0);
/** "17 January 2027", where a page puts it straight after `label`. */
const dateAfter = (label: string, text: string) =>
  text.match(new RegExp(`${label} (\\d{1,2} [A-Z][a-z]+ \\d{4})`))?.[1];

/** Every surface that is, or summarises, a certificate the learner holds. */
async function certificateSurfaces() {
  const json = await getPublicCredentialJson(ID, 'https://carsi.com.au');
  const mine = (await (await myCredentials(request('/api/lms/credentials/me'))).json())[0];
  const pack = (await getProofPackPayloadForStudent('learner', 'https://carsi.com.au'))!;
  const dashboard = (await getLearnerDashboardSummary('learner'))!;
  const verify = page(<CredentialVerificationPageContent credential={json!} credentialId={ID} />);
  const courses = page(<EnrolledCourseList enrollments={dashboard.enrollments} />);
  const home = page(
    <DashboardLearningSection
      claims={null}
      summary={dashboard}
      resume={null}
      recommendations={[]}
      dbConfigured
      enrolmentQueryFailed={false}
    />
  );
  const team = (await getTeamTrainingRecordsForOwner('owner')) as TeamTrainingRecords;
  const list = await opened(
    <StudentCredentialsPage />,
    { '/api/lms/credentials/me': [mine] },
    'View certificate'
  );
  const teamPage = await opened(
    <TeamRecordsPage />,
    { '/api/lms/teams/records': { records: team } },
    'Course title'
  );
  return {
    learnerDownload: await certificateFrom(async () => {
      expect((await learnerCertificate(request('/certificate'), params)).status).toBe(200);
    }),
    adminDownload: await certificateFrom(async () => {
      const res = await adminCertificate(request('/certificate?studentId=learner'), params);
      expect(res.status).toBe(200);
    }),
    publicDownload: await certificateFrom(() => getPublicCredentialPdfBuffer(ID)),
    verifyData: { hours: json!.cec_hours, date: formatCertificateDay(json!.completed_at!) },
    verifyPage: { hours: cecHoursOn(verify), date: dateAfter('Completed', verify) },
    verifyWording: {
      hours: Number(json!.certificate_wording.cecCreditsValue?.match(/^\d+/)?.[0] ?? 0),
      date: formatCertificateDay(json!.completed_at!),
    },
    credentialData: { hours: mine.cec_hours, date: formatCertificateDay(mine.completed_date) },
    credentialList: { hours: cecHoursOn(list), date: dateAfter('Completed', list) },
    recordData: {
      hours: pack.credentials[0].cec_hours ?? 0,
      date: formatCertificateDay(pack.credentials[0].completed_date),
    },
    recordPage: recordLine(await recordPage(pack)),
    recordPdf: recordLine(await recordPdf(pack)),
    dashboardData: {
      hours: dashboard.enrollments[0].cec_hours ?? 0,
      date: formatCertificateDay(dashboard.enrollments[0].completed_at!),
    },
    dashboardCourse: {
      hours: Number(courses.match(/Approved IICRC CEC (\d+)/)?.[1] ?? 0),
      date: dateAfter('Completed', courses),
    },
    dashboardTotal: {
      hours: dashboard.cecHoursFromCompleted,
      date: formatCertificateDay(dashboard.enrollments[0].completed_at!),
    },
    homePage: {
      hours: Number(home.match(/CECs earned (\d+)/)?.[1]),
      date: dateAfter('Completed', home),
    },
    // The employer's team record states no hours, but its date must be the certificate's.
    teamRecord: {
      hours: json!.cec_hours,
      date: dateAfter('100%', teamPage),
    },
    teamExport: {
      hours: json!.cec_hours,
      date: formatCertificateDay(
        teamRecordsToCsv(team).split('\n')[1].split(',')[9] as CertificateDay
      ),
    },
  };
}

/** The staff page for one learner, as staff see it. */
function adminPage() {
  const progress = mapUserToAdminProgress(
    { id: 'learner', ...(h.enrolment.student as Row) } as never,
    [h.enrolment] as never,
    new Map(),
    new Map(),
    null
  );
  const text = page(
    <AdminUserDetailClient user={progress} roleNames={['student']} catalogCourses={[]} />
  );
  // The badge beside the course name. A course that earned nothing must show no badge, not "0 CEC".
  const badge = text.match(/(\S+) CEC Course title/);
  expect(badge?.[1]).not.toBe('0');
  return {
    hours: badge ? Number(badge[1]) : 0,
    date: dateAfter('finished', text),
  };
}

/** Every surface that counts hours toward an IICRC renewal, for staff, learners and reminders. */
async function claimSurfaces() {
  return {
    renewalSummary: (await getRenewalSummaryForStudent('learner'))!.cec_earned_lifetime,
    adminSubmissionList: (await listIicrcCecSubmissionsForAdmin())[0].cec_hours ?? 0,
    adminSubmission: (await getRenewalSubmissionDetail('submission'))!.cec_hours ?? 0,
    learnerSubmissions: (await listRenewalSubmissionsForStudent('learner'))[0].cec_hours ?? 0,
  };
}

/** The staff overview's count of finished courses that earned claimable CEC credit. */
const claimableCount = async () => (await getAdminDashboardData()).kpis.cecCompletions;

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
    h.emails.length = 0;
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
    expect(await claimableCount()).toBe(hours > 0 ? 1 : 0);
    expect(adminPage()).toEqual({ hours, date });

    const sent = await submit();
    if (hours > 0) {
      expect(sent).toEqual({
        status: 'sent',
        hours,
        date,
        again: first && first !== latest ? '19 January 2027' : null,
        attached: { hours, date, issued: ISSUED },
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

  it('a first download, or a submission, never changes the issue date anyone sees', async () => {
    const latest = '19 January 2027';
    const verifyPage = async () => {
      const json = await getPublicCredentialJson(ID, 'https://carsi.com.au');
      return dateAfter(
        'Date issued',
        page(<CredentialVerificationPageContent credential={json!} credentialId={ID} />)
      );
    };
    const download = async () => {
      h.certificates.length = 0;
      expect((await learnerCertificate(request('/certificate'), params)).status).toBe(200);
      return printed(h.certificates[0]).issued;
    };
    const adminDownload = async () => {
      h.certificates.length = 0;
      const res = await adminCertificate(request('/certificate?studentId=learner'), params);
      expect(res.status).toBe(200);
      return printed(h.certificates[0]).issued;
    };
    const attachment = async () => (await submit()).attached?.issued;
    for (const issue of [download, adminDownload, attachment]) {
      enrol(original, JAN_17, JAN_19);
      h.enrolment.certificateIssuedAt = null;
      expect(await verifyPage()).toBe(latest);
      expect(await issue()).toBe(latest);
      expect(h.enrolment.certificateIssuedAt).toEqual(new Date(JAN_19));
      expect(await verifyPage()).toBe(latest);
      vi.setSystemTime(new Date('2027-04-20T12:00:00Z'));
      expect(await download()).toBe(latest);
      expect(await verifyPage()).toBe(latest);
      vi.setSystemTime(NOW);
    }
  });

  it('a completion before the register keeps its certificate and is never claimed', async () => {
    enrol(original, null, '2023-01-01T12:00:00Z');
    const certificates = await certificateSurfaces();
    expect(certificates).toEqual(all(certificates, { hours: 1, date: '1 January 2023' }));
    const claims = await claimSurfaces();
    expect(claims).toEqual(all(claims, 0));
    expect(await claimableCount()).toBe(0);
    expect(adminPage()).toEqual({ hours: 0, date: '1 January 2023' });
    expect(await submit()).toMatchObject({ status: 'skipped', hours: null });
    expect(h.emails).toEqual([]);
  });

  it('a submission already sent stays visible and is never refused, whatever it earns today', async () => {
    enrol(original, null, '2023-01-01T12:00:00Z');
    Object.assign(h.submission!, { status: 'sent', renewalStatus: 'sent' });
    const again = await manualSendIicrcCecForEnrollment({
      enrollmentId: ID,
      studentId: 'learner',
      initiatedByAdminEmail: 'admin@example.com',
    });
    expect(again).toMatchObject({ status: 'sent', alreadySent: true });
    expect(h.emails).toEqual([]);

    const progress = mapUserToAdminProgress(
      { id: 'learner', ...(h.enrolment.student as Row) } as never,
      [h.enrolment] as never,
      new Map(),
      new Map(),
      null
    );
    progress.enrollments[0].renewalSubmissionId = 'submission';
    progress.enrollments[0].renewalStatus = 'sent';
    const text = page(
      <AdminUserDetailClient user={progress} roleNames={['student']} catalogCourses={[]} />
    );
    expect(text).toContain('View communication log');
    expect(text).not.toContain('Send CEC hours');
  });

  it('a later completion is labelled as one on the verify page and training record', async () => {
    enrol(original, JAN_17, JAN_19);
    const json = await getPublicCredentialJson(ID, 'https://carsi.com.au');
    expect(json).toMatchObject({ completed_again_at: '2027-01-19' });
    expect(
      page(<CredentialVerificationPageContent credential={json!} credentialId={ID} />)
    ).toMatch(
      /Completed again on 19 January 2027 ?\. The certificate shows the first completion\./
    );
    const pack = (await getProofPackPayloadForStudent('learner', 'https://carsi.com.au'))!;
    expect(pack.credentials[0]).toMatchObject({ completed_again_date: '2027-01-19' });
    const line = '1 hour · completed 2027-01-17 · completed again 2027-01-19 · issued 2027-03-01';
    expect(await recordPage(pack)).toContain(line);
    expect(await recordPdf(pack)).toContain(line);
  });

  it('a single completion prints no repeat on the verify page or training record', async () => {
    enrol(original, JAN_17, JAN_17);
    const json = await getPublicCredentialJson(ID, 'https://carsi.com.au');
    const verify = page(<CredentialVerificationPageContent credential={json!} credentialId={ID} />);
    const pack = (await getProofPackPayloadForStudent('learner', 'https://carsi.com.au'))!;
    const line = '1 hour · completed 2027-01-17 · issued 2027-03-01';
    const record = await recordPage(pack);
    const pdf = await recordPdf(pack);
    expect(dateAfter('Completed', verify)).toBe('17 January 2027');
    expect(record).toContain(line);
    expect(pdf).toContain(line);
    for (const text of [verify, record, pdf]) expect(text).not.toMatch(/again/i);
  });

  // The last second and first instant of a day in Brisbane (14:00 UTC) and in UTC, where the
  // approval ends, on a server or a reader's computer set to each of these zones.
  const MIDNIGHTS = [
    ['2027-01-17T13:59:59.999Z', 1, '17 January 2027'],
    ['2027-01-17T14:00:00.000Z', 1, '17 January 2027'],
    ['2027-01-17T23:59:59.999Z', 1, '17 January 2027'],
    ['2027-01-18T00:00:00.000Z', 0, '18 January 2027'],
  ] as const;
  const ZONES = ['UTC', 'Australia/Brisbane', 'Pacific/Auckland', 'America/Los_Angeles'];

  it.each(ZONES.flatMap((zone) => MIDNIGHTS.map((m) => [zone, ...m] as const)))(
    'the clock set to %s does not move the date of a completion at %s',
    async (zone, at, hours, date) => {
      vi.stubEnv('TZ', zone);
      expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
      enrol(original, at, '2027-03-02T23:30:00Z');
      h.enrolment.certificateIssuedAt = new Date('2027-03-01T23:30:00Z');
      const certificates = await certificateSurfaces();
      expect(certificates).toEqual(all(certificates, { hours, date }));
      expect(adminPage()).toEqual({ hours, date });
      const json = await getPublicCredentialJson(ID, 'https://carsi.com.au');
      const verify = page(
        <CredentialVerificationPageContent credential={json!} credentialId={ID} />
      );
      expect(dateAfter('Completed again on', verify)).toBe('2 March 2027');
      // The issue date: 1 March in UTC, already 2 March in Brisbane.
      expect(dateAfter('Date issued', verify)).toBe('1 March 2027');
      expect(h.certificates[0]).toMatchObject({ issuedDate: '1 March 2027' });
      const mine = (await (await myCredentials(request('/api/lms/credentials/me'))).json())[0];
      const pack = await getProofPackPayloadForStudent('learner', 'https://carsi.com.au');
      expect([mine.issued_date, pack!.credentials[0].issued_date]).toEqual([
        '2027-03-01',
        '2027-03-01',
      ]);
      const sent = await submit();
      if (hours > 0) {
        expect(sent).toMatchObject({ hours, date, again: '2 March 2027', attached: { date } });
      } else {
        expect(sent).toMatchObject({ status: 'skipped' });
      }
    }
  );

  it('ending an approval early never takes back credit a learner already has', async () => {
    // Runs the register check and the real credit rule together, at any time of day.
    const { findChangedCecHistory } = await import('../../../scripts/check-cec-approvals.mjs');
    const register = (entry: CecApprovalEntry) => ({ version: 1, approvals: [entry] });
    const hoursAt = (entry: CecApprovalEntry, at: Date) =>
      resolveCourseCredit({
        slug: SLUG,
        enrollment: { firstCompletedAt: at, completedAt: at },
        use: 'claim',
        entries: [entry],
      }).earnedHours;
    let accepted = 0;
    for (const now of ['00:00:00', '03:58:00', '12:00:00', '23:59:59'].map(
      (t) => new Date(`2026-12-27T${t}Z`)
    )) {
      for (const expiresAt of ['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29']) {
        const held: CecApprovalEntry = {
          slug: SLUG,
          status: 'not_submitted',
          approvedHours: null,
          priorPeriods: [{ ...FIRST, expiresAt }],
        };
        if (findChangedCecHistory(register(original), register(held), now).length > 0) continue;
        accepted += 1;
        // Finished that morning, just now, and while the change is on its way to the live site.
        for (const hours of [-24, -2, 0, 12, 23]) {
          const at = new Date(now.getTime() + hours * 3_600_000);
          expect(hoursAt(held, at), `${now.toISOString()} ${expiresAt} ${hours}`).toBe(1);
        }
      }
    }
    expect(accepted).toBe(5);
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
