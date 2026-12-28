/**
 * GP-912 on a REAL PostgreSQL: a learner's CEC submission is emailed to the IICRC at most once,
 * unless a staff member has checked that an unclear send did not go.
 *
 * The mail provider, the PDF and the file upload are stand-ins; the rows, the locks and the SQL are
 * real. Runs in CI's E2E job (`npm run test:pg`) on a disposable database; locally it skips.
 */
import { randomUUID } from 'node:crypto';

import pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { pgSuiteTarget } from '@/test-utils/pg-disposable';

const TARGET = pgSuiteTarget(process.env);
// On the approvals register (data/seed/cec-approvals.json), and finished inside its approval.
const CEC_SLUG = 'introduction-to-porous-materials-drying';
const FINISHED = '2026-06-01T03:00:00Z';

const sendEmail = vi.hoisted(() => vi.fn());
const uploadPdf = vi.hoisted(() => vi.fn());
const renderPdf = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/email', () => ({ sendEmail }));
vi.mock('@/lib/server/cloudinary-upload', () => ({
  isCloudinaryConfigured: () => true,
  uploadCertificatePdfToCloudinary: uploadPdf,
}));
vi.mock('@/lib/server/certificate-pdf', () => ({
  buildCompletionCertificatePdf: renderPdf,
  completionCertificateDataFromEnrollment: () => ({}),
}));

if (!TARGET.runnable) {
  describe('IICRC submission is sent once (real PostgreSQL)', () => {
    if (TARGET.refusal) {
      it('refuses: needs a disposable loopback DATABASE_URL (CARSI_PG_DISPOSABLE=1)', () => {
        throw new Error(TARGET.refusal!);
      });
    } else {
      it.skip('runs in CI (E2E job, `npm run test:pg`): no local DATABASE_URL here', () => {});
    }
  });
}

describe.runIf(TARGET.runnable)('IICRC submission is sent once (real PostgreSQL)', () => {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  let prisma: typeof import('@/lib/prisma').prisma;
  let submissions: typeof import('./iicrc-cec-submission');
  let ids: { learner: string; instructor: string; course: string; enrolment: string };

  beforeAll(async () => {
    await db.connect();
    ({ prisma } = await import('@/lib/prisma'));
    submissions = await import('./iicrc-cec-submission');
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma?.$disconnect().catch(() => {});
    await db.end().catch(() => {});
  });

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('IICRC_CEC_AUTO_SUBMIT', 'true');
    renderPdf.mockReset().mockResolvedValue(new Uint8Array([1]));
    uploadPdf.mockReset().mockResolvedValue({ url: 'https://files.invalid/certificate.pdf' });
    sendEmail.mockReset().mockResolvedValue({ sent: true, messageId: 'm1' });
    ids = {
      learner: randomUUID(),
      instructor: randomUUID(),
      course: randomUUID(),
      enrolment: randomUUID(),
    };
    await db.query(
      "INSERT INTO lms_users (id, email, full_name, iicrc_member_number, hashed_password) VALUES ($1, $2, 'Test Learner', '12345', 'x'), ($3, $4, 'Test Instructor', NULL, 'x')",
      [
        ids.learner,
        `learner-${ids.learner}@pg-test.invalid`,
        ids.instructor,
        `inst-${ids.instructor}@pg-test.invalid`,
      ]
    );
    await db.query(
      "INSERT INTO lms_courses (id, slug, title, instructor_id, status, price_aud) VALUES ($1, $2, 'Send once', $3, 'published', 0)",
      [ids.course, CEC_SLUG, ids.instructor]
    );
    await db.query(
      "INSERT INTO lms_enrollments (id, student_id, course_id, status, completed_at, first_completed_at) VALUES ($1, $2, $3, 'completed', $4, $4)",
      [ids.enrolment, ids.learner, ids.course, FINISHED]
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.query('DELETE FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1', [
      ids.enrolment,
    ]);
    await db.query('DELETE FROM lms_courses WHERE id = $1', [ids.course]);
    await db.query('DELETE FROM lms_users WHERE id = ANY($1::uuid[])', [
      [ids.learner, ids.instructor],
    ]);
  });

  const row = async () =>
    (
      await db.query(
        'SELECT id, status, failure_reason, sent_at, updated_at, provider_message_id FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1',
        [ids.enrolment]
      )
    ).rows[0];
  const log = async () =>
    (
      await db.query(
        "SELECT delivery_status FROM lms_iicrc_cec_communications WHERE enrollment_id = $1 AND kind = 'iicrc_submission' ORDER BY created_at",
        [ids.enrolment]
      )
    ).rows.map((r) => r.delivery_status);
  /** Emails to the IICRC. The learner's own receipt is a separate email and is not counted. */
  const toIicrc = () =>
    sendEmail.mock.calls.filter(([m]) => !String(m.to).endsWith('@pg-test.invalid')).length;
  const auto = () => submissions.processIicrcCecSubmissionForEnrollment(ids.enrolment);
  const manual = () =>
    submissions.manualSendIicrcCecForEnrollment({
      enrollmentId: ids.enrolment,
      studentId: ids.learner,
      iicrcMemberNumber: '12345',
    });
  const retry = async (confirmedNotSent = false) =>
    submissions.retryIicrcCecSubmission((await row()).id, { confirmedNotSent });
  /** Make the last write look as old as this, as if the process had died then. */
  const age = (minutes: number) =>
    db.query(
      `UPDATE lms_iicrc_cec_submissions SET updated_at = now() - make_interval(mins => $2) WHERE enrollment_id = $1`,
      [ids.enrolment, minutes]
    );
  const timedOut = { sent: false, reason: 'send_failed', mayHaveBeenSent: true };

  it('sends once and records it', async () => {
    expect((await auto()).status).toBe('sent');
    expect(await row()).toMatchObject({ status: 'sent', provider_message_id: 'm1' });
    expect((await row()).sent_at).toBeInstanceOf(Date);
    expect((await auto()).status).toBe('sent');
    expect((await retry()).status).toBe('sent');
    expect((await manual()).alreadySent).toBe(true);
    expect(toIicrc()).toBe(1);
    expect(await log()).toEqual(['sent']);
  });

  it.each([
    ['the first time', false],
    ['after an earlier send failed', true],
  ])('sends once when several sends start together, %s', async (_name, failedBefore) => {
    if (failedBefore) {
      sendEmail.mockResolvedValueOnce({ sent: false, reason: 'provider_error' });
      expect((await auto()).status).toBe('failed');
      sendEmail.mockClear();
    }
    // Hold every send at the last step before the claim, so all of them reach it at once.
    let arrived = 0;
    let open = () => {};
    const gate = new Promise<void>((r) => (open = r));
    uploadPdf.mockImplementation(async () => {
      if (++arrived === 4) open();
      await gate;
      return { url: 'https://files.invalid/certificate.pdf' };
    });
    await Promise.all([auto(), auto(), manual(), failedBefore ? retry() : auto()]);
    expect(arrived).toBe(4);
    expect(toIicrc()).toBe(1);
    expect((await row()).status).toBe('sent');
  });

  it('a second send finds one in progress and leaves it alone', async () => {
    let finish = (_: unknown) => {};
    sendEmail.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const first = auto();
    await vi.waitFor(() => expect(toIicrc()).toBe(1));
    expect((await row()).status).toBe('unconfirmed');
    expect((await retry()).status).toBe('unconfirmed');
    expect((await manual()).status).toBe('unconfirmed');
    // Not even staff saying "it did not go" can restart a send that is still running.
    expect((await retry(true)).status).toBe('unconfirmed');
    expect(await submissions.confirmIicrcCecSubmissionSent((await row()).id, 'a@b.c')).toBe(false);
    finish({ sent: true, messageId: 'm1' });
    expect((await first).status).toBe('sent');
    expect(toIicrc()).toBe(1);
  });

  it('a send that stops while its files are being made can be tried again', async () => {
    uploadPdf.mockRejectedValueOnce(new Error('upload failed'));
    expect((await auto()).status).toBe('failed');
    expect(await row()).toMatchObject({ status: 'failed', failure_reason: 'upload failed' });
    expect(toIicrc()).toBe(0);
    expect((await retry()).status).toBe('sent');
    expect(toIicrc()).toBe(1);
    expect(await log()).toEqual(['failed', 'sent']);
  });

  it('files that fail in one send do not mark another send as failed', async () => {
    uploadPdf.mockImplementationOnce(async () => {
      expect((await auto()).status).toBe('sent');
      throw new Error('upload failed');
    });
    expect((await auto()).status).toBe('sent');
    expect((await row()).status).toBe('sent');
    expect(toIicrc()).toBe(1);
  });

  it('a refusal by the mail provider can be tried again', async () => {
    sendEmail.mockResolvedValueOnce({ sent: false, reason: 'provider_error' });
    expect((await auto()).status).toBe('failed');
    expect(await row()).toMatchObject({ status: 'failed', failure_reason: 'provider_error' });
    expect((await retry()).status).toBe('sent');
    expect(toIicrc()).toBe(2);
  });

  it.each([
    ['times out', () => Promise.resolve(timedOut)],
    ['throws', () => Promise.reject(new Error('gone'))],
  ])('a send that %s is not repeated until staff say it did not go', async (_name, answer) => {
    sendEmail.mockImplementationOnce(answer);
    expect((await auto()).status).toBe('unconfirmed');
    expect(await log()).toEqual(['pending']);
    await age(60);
    expect((await auto()).status).toBe('unconfirmed');
    expect((await retry()).status).toBe('unconfirmed');
    expect(await manual()).toMatchObject({
      status: 'unconfirmed',
      detail: expect.stringContaining('may already have reached the IICRC'),
    });
    expect(toIicrc()).toBe(1);
    // None of those got as far as making the certificate again.
    expect(uploadPdf).toHaveBeenCalledTimes(1);

    // Two staff members answer at the same time: still one more email.
    await Promise.all([retry(true), retry(true)]);
    expect(toIicrc()).toBe(2);
    expect((await row()).status).toBe('sent');
  });

  it('staff can record that an unclear email did go', async () => {
    sendEmail.mockResolvedValueOnce(timedOut);
    await auto();
    await age(60);
    const { id, updated_at: handedOver } = await row();
    expect(await submissions.confirmIicrcCecSubmissionSent(id, 'staff@pg-test.invalid')).toBe(true);
    expect(await row()).toMatchObject({ status: 'sent', sent_at: handedOver });
    const notes = await db.query(
      'SELECT author_admin_email FROM lms_iicrc_cec_submission_notes WHERE submission_id = $1',
      [id]
    );
    expect(notes.rows).toEqual([{ author_admin_email: 'staff@pg-test.invalid' }]);
    expect(await submissions.confirmIicrcCecSubmissionSent(id, 'staff@pg-test.invalid')).toBe(
      false
    );
    expect((await retry(true)).status).toBe('sent');
    expect(toIicrc()).toBe(1);
  });

  it('an email that went is never marked failed because the audit log could not be written', async () => {
    vi.spyOn(prisma.lmsIicrcCecCommunication, 'create').mockRejectedValue(new Error('log down'));
    expect((await auto()).status).toBe('sent');
    expect((await row()).status).toBe('sent');
    expect((await retry()).status).toBe('sent');
    expect(toIicrc()).toBe(1);
  });

  it('an email that went is not sent again when the database would not record it', async () => {
    // The database refuses any write that says "sent", as if it dropped out after the send.
    await db.query(
      `ALTER TABLE lms_iicrc_cec_submissions ADD CONSTRAINT refuse_sent CHECK (status <> 'sent' OR enrollment_id <> '${ids.enrolment}')`
    );
    try {
      expect((await auto()).status).toBe('unconfirmed');
      await age(60);
      expect((await retry()).status).toBe('unconfirmed');
      expect(toIicrc()).toBe(1);
    } finally {
      await db.query('ALTER TABLE lms_iicrc_cec_submissions DROP CONSTRAINT refuse_sent');
    }
  });

  it('a course finished outside an approval leaves an unclear email as it is', async () => {
    sendEmail.mockResolvedValueOnce(timedOut);
    await auto();
    await age(60);
    await db.query(
      "UPDATE lms_enrollments SET completed_at = '2020-01-01', first_completed_at = '2020-01-01' WHERE id = $1",
      [ids.enrolment]
    );
    expect((await retry(true)).status).toBe('unconfirmed');
    expect((await manual()).status).toBe('unconfirmed');
    expect((await row()).status).toBe('unconfirmed');
    expect(toIicrc()).toBe(1);
  });

  it('a slow send does not follow an unclear one that happened while it was preparing', async () => {
    uploadPdf.mockImplementationOnce(async () => {
      sendEmail.mockResolvedValueOnce(timedOut);
      expect((await auto()).status).toBe('unconfirmed');
      await age(60);
      return { url: 'https://files.invalid/certificate.pdf' };
    });
    expect((await auto()).status).toBe('unconfirmed');
    expect(toIicrc()).toBe(1);
  });

  it('the staff list asks for a check only once the send is no longer running', async () => {
    sendEmail.mockResolvedValueOnce(timedOut);
    await auto();
    const listed = async () =>
      (await submissions.listIicrcCecSubmissionsForAdmin({ limit: 500 })).find(
        (r) => r.enrollment_id === ids.enrolment
      )!.needs_delivery_check;
    expect(await listed()).toBe(false);
    await age(3);
    expect(await listed()).toBe(true);
    await retry(true);
    await age(3);
    expect(await listed()).toBe(false);
  });
});
