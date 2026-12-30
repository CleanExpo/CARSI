import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  user: vi.fn(),
  course: vi.fn(),
  enrolmentByCourse: vi.fn(),
  enrolment: vi.fn(),
  enrolments: vi.fn(),
  create: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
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
  },
}));

import { CertificateArt } from '@/lib/certificate/CertificateArt';
import { completionCertificateDataFromEnrollment } from '@/lib/server/certificate-pdf';
import { getLearnerDashboardSummary } from '@/lib/server/learner-dashboard-data';
import { CREDIT_HOLD_SLUGS } from '@/lib/seed/credit-hold';

import { adminGrantEnrollment, adminGrantEnrollments } from './admin-enrollment-mutations';

const studentId = 's1';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('DATABASE_URL', 'postgres://test');
  db.user.mockResolvedValue({ id: studentId });
  db.course.mockImplementation(async ({ where }) => ({ id: where.slug, slug: where.slug }));
  db.enrolmentByCourse.mockResolvedValue(null);
  db.enrolment.mockResolvedValue(null);
  db.create.mockImplementation(async ({ data }) => data);
});

describe('a course rewritten after its approval', () => {
  it.each(CREDIT_HOLD_SLUGS)('%s takes no new staff enrolment', async (courseSlug) => {
    await expect(adminGrantEnrollment({ studentId, courseSlug })).rejects.toThrow(
      'COURSE_ON_CREDIT_HOLD'
    );
    expect(db.course).not.toHaveBeenCalled();
    expect(db.create).not.toHaveBeenCalled();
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
      ).resolves.toEqual({ kind: 'already_enrolled', enrollmentId: 'e1' });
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
