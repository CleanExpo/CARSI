import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Enrolments left in the pretend database. */
const rows = vi.hoisted(() => [] as unknown[]);
const db = vi.hoisted(() => ({
  user: vi.fn(),
  course: vi.fn(),
  enrolmentByCourse: vi.fn(),
  enrolment: vi.fn(),
  enrolments: vi.fn(),
  create: vi.fn(),
  session: vi.fn(),
}));
vi.mock('@/lib/admin/admin-session', () => ({ getAdminSessionOrNull: db.session }));
vi.mock('@/lib/prisma', () => {
  const prisma = {
    /** Like the real one: what the callback created is lost when it throws. */
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const before = rows.length;
      try {
        return await fn(prisma);
      } catch (e) {
        rows.length = before;
        throw e;
      }
    },
    lmsUser: { findUnique: db.user },
    lmsCourse: { findUnique: db.course },
    lmsEnrollment: {
      findFirst: db.enrolmentByCourse,
      findUnique: db.enrolment,
      findMany: db.enrolments,
      create: db.create,
    },
    lmsLessonProgress: { findMany: vi.fn(async () => []) },
    lmsIicrcCecSubmission: { findMany: vi.fn(async () => []) },
  };
  return { prisma };
});

import { CertificateArt } from '@/lib/certificate/CertificateArt';
import { completionCertificateDataFromEnrollment } from '@/lib/server/certificate-pdf';
import { getLearnerDashboardSummary } from '@/lib/server/learner-dashboard-data';
import { CREDIT_HOLD_SLUGS, creditHoldReason } from '@/lib/seed/credit-hold';

import { POST } from '../../../app/api/admin/enrollments/route';
import { adminGrantEnrollment, adminGrantEnrollments } from './admin-enrollment-mutations';

const studentId = 's1';
/** The approvals for these courses are in force on the first day and have all lapsed by the second. */
const TODAY = new Date('2026-12-31T00:00:00Z');
const AFTER_EXPIRY = new Date('2027-07-01T00:00:00Z');

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ now: TODAY, toFake: ['Date'] });
  rows.length = 0;
  vi.stubEnv('DATABASE_URL', 'postgres://test');
  db.user.mockResolvedValue({ id: studentId });
  db.course.mockImplementation(async ({ where }) => ({
    id: where.slug,
    slug: where.slug,
    status: 'draft',
    isPublished: false,
  }));
  db.enrolmentByCourse.mockResolvedValue(null);
  db.enrolment.mockResolvedValue(null);
  db.create.mockImplementation(async ({ data }) => {
    rows.push(data);
    return data;
  });
});
afterEach(() => vi.useRealTimers());

describe('a course rewritten after its approval', () => {
  it.each(CREDIT_HOLD_SLUGS)('%s takes no new staff enrolment', async (courseSlug) => {
    await expect(adminGrantEnrollment({ studentId, courseSlug })).rejects.toThrow(
      'COURSE_ON_CREDIT_HOLD'
    );
    expect(db.course).not.toHaveBeenCalled();
    expect(db.create).not.toHaveBeenCalled();
  });

  it.each(CREDIT_HOLD_SLUGS)('%s stays closed after its old approval runs out', async (slug) => {
    vi.setSystemTime(AFTER_EXPIRY);
    expect(creditHoldReason(slug)).toBeNull();
    await expect(adminGrantEnrollment({ studentId, courseSlug: slug })).rejects.toThrow(
      'COURSE_ON_CREDIT_HOLD'
    );
    await expect(adminGrantEnrollments({ studentId, courseSlugs: [slug] })).rejects.toThrow(
      'COURSE_ON_CREDIT_HOLD'
    );
    // A course with no row yet is a catalogue draft, so it is closed too.
    db.course.mockResolvedValue(null);
    await expect(adminGrantEnrollment({ studentId, courseSlug: slug })).rejects.toThrow(
      'COURSE_ON_CREDIT_HOLD'
    );
    expect(db.create).not.toHaveBeenCalled();
    // Published without credit once the approval has lapsed: staff may enrol again.
    db.course.mockResolvedValue({ id: 'c', slug, status: 'published', isPublished: true });
    await expect(adminGrantEnrollment({ studentId, courseSlug: slug })).resolves.toMatchObject({
      kind: 'created',
    });
  });

  it('leaves nobody enrolled when access is removed between the check and the grant', async () => {
    const held = CREDIT_HOLD_SLUGS[0]!;
    db.enrolmentByCourse.mockResolvedValue({ id: 'e1', status: 'active' });
    db.enrolment.mockImplementation(async ({ where }) =>
      where.studentId_courseId.courseId === held ? { id: 'e1', status: 'refunded' } : null
    );
    await expect(
      adminGrantEnrollments({ studentId, courseSlugs: ['another-course', held] })
    ).rejects.toThrow('COURSE_ON_CREDIT_HOLD');
    expect(db.create).toHaveBeenCalledTimes(1);
    expect(rows).toEqual([]);
  });

  it('refuses a whole batch before enrolling anyone', async () => {
    const courseSlugs = ['another-course', ` ${CREDIT_HOLD_SLUGS[0]!.toUpperCase()} `];
    await expect(adminGrantEnrollments({ studentId, courseSlugs })).rejects.toThrow(
      'COURSE_ON_CREDIT_HOLD'
    );
    expect(db.create).not.toHaveBeenCalled();
  });

  it('leaves an enrolment the learner already holds, and other courses, alone', async () => {
    await expect(
      adminGrantEnrollment({ studentId, courseSlug: 'another-course' })
    ).resolves.toMatchObject({ kind: 'created' });
    for (const status of ['active', 'completed']) {
      db.enrolmentByCourse.mockResolvedValue({ id: 'e1', status });
      db.enrolment.mockResolvedValue({ id: 'e1', status });
      await expect(
        adminGrantEnrollment({ studentId, courseSlug: CREDIT_HOLD_SLUGS[0]! })
      ).resolves.toEqual({ kind: 'already_enrolled', enrollmentId: 'e1', hasAccess: true });
    }
  });

  it.each(['revoked', 'refunded', 'disputed', 'unknown'])(
    'does not report a %s learner as enrolled, and refuses the whole selection',
    async (status) => {
      const held = CREDIT_HOLD_SLUGS[0]!;
      db.enrolmentByCourse.mockResolvedValue({ id: 'e1', status });
      db.enrolment.mockResolvedValue({ id: 'e1', status });
      await expect(adminGrantEnrollment({ studentId, courseSlug: held })).rejects.toThrow(
        'COURSE_ON_CREDIT_HOLD'
      );
      await expect(
        adminGrantEnrollments({ studentId, courseSlugs: ['another-course', held] })
      ).rejects.toThrow('COURSE_ON_CREDIT_HOLD');
      // A course they could be given is not granted before the refusal.
      db.enrolment.mockResolvedValue(null);
      await expect(
        adminGrantEnrollments({ studentId, courseSlugs: ['another-course', held] })
      ).rejects.toThrow('COURSE_ON_CREDIT_HOLD');
      expect(db.create).not.toHaveBeenCalled();
      db.enrolment.mockResolvedValue({ id: 'e1', status });
      // Access removed between the first check and the grant.
      db.enrolmentByCourse.mockResolvedValue({ id: 'e1', status: 'active' });
      await expect(adminGrantEnrollment({ studentId, courseSlug: held })).rejects.toThrow(
        'COURSE_ON_CREDIT_HOLD'
      );
      expect(db.create).not.toHaveBeenCalled();
    }
  );

  it.each(CREDIT_HOLD_SLUGS)('%s shows credit only for the old text', async (slug) => {
    const row = (completedAt: Date | null) => ({
      id: 'e1',
      studentId,
      courseId: 'c1',
      status: completedAt ? 'completed' : 'active',
      enrolledAt: new Date('2026-01-01'),
      lastAccessedLessonId: null,
      completedAt,
      firstCompletedAt: completedAt,
      certificateIssuedAt: null,
      student: { fullName: 'Jane Smith', email: 'jane@example.com' },
      course: { title: 'T', slug, thumbnailUrl: null, durationHours: 1, modules: [] },
    });
    const old = new Date('2026-06-01');
    const rewritten = new Date('2027-01-05');
    for (const [completedAt, hours] of [
      [old, 1],
      [rewritten, null],
      [null, null],
    ] as const) {
      db.enrolments.mockResolvedValue([row(completedAt)]);
      const summary = await getLearnerDashboardSummary(studentId);
      expect(summary?.enrollments[0]?.cec_hours ?? null).toBe(hours);
    }
    const certificate = (at: Date) => {
      const data = completionCertificateDataFromEnrollment(
        row(at) as never,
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
    };
    expect(certificate(old)).toContain('IICRC CEC');
    expect(certificate(rewritten)).not.toMatch(/IICRC|\bCECs?\b/);
  });
});

describe('an ordinary course', () => {
  it.each(['revoked', 'refunded', 'disputed', 'unknown'])(
    'reports a %s enrolment as no access, not as enrolled',
    async (status) => {
      db.enrolment.mockImplementation(async ({ where }) =>
        where.studentId_courseId.courseId === 'closed-before' ? { id: 'e1', status } : null
      );
      await expect(
        adminGrantEnrollment({ studentId, courseSlug: 'closed-before' })
      ).resolves.toEqual({ kind: 'already_enrolled', enrollmentId: 'e1', hasAccess: false });
      await expect(
        adminGrantEnrollments({ studentId, courseSlugs: ['closed-before', 'new-course'] })
      ).resolves.toMatchObject({ created: 1, alreadyEnrolled: 0, noAccess: ['closed-before'] });
    }
  );
});

describe('POST /api/admin/enrollments', () => {
  const post = (body: string) =>
    POST(new Request('https://x.test/api/admin/enrollments', { method: 'POST', body }) as never);
  beforeEach(() => {
    db.session.mockResolvedValue({ email: 'admin@example.com' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it.each(['null', '7', '[]', '"text"', 'not json', '{}'])('answers 400 to %s', async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(db.create).not.toHaveBeenCalled();
  });

  it('tells staff which course gave no access', async () => {
    db.enrolment.mockResolvedValue({ id: 'e1', status: 'refunded' });
    const res = await post(JSON.stringify({ studentId, courseSlug: 'closed-before' }));
    expect(await res.json()).toMatchObject({ created: 0, noAccess: ['closed-before'] });
  });

  it('says no one was enrolled only when no one was', async () => {
    const res = await post(
      JSON.stringify({ studentId, courseSlugs: ['another-course', CREDIT_HOLD_SLUGS[0]] })
    );
    expect(res.status).toBe(409);
    expect((await res.json()).detail).toContain('No one was enrolled');
    expect(rows).toEqual([]);
  });
});
