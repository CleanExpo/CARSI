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
const TIMED_OUT = { sent: false, reason: 'send_failed', mayHaveBeenSent: true };

const sendEmail = vi.hoisted(() => vi.fn());
const uploadPdf = vi.hoisted(() => vi.fn());
const renderPdf = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/email', () => ({ sendEmail }));
vi.mock('@/lib/server/cloudinary-upload', () => ({
  isCloudinaryConfigured: () => true,
  uploadCertificatePdfToCloudinary: uploadPdf,
}));
/** Runs between taking the right to send and sending, as if the process stood still there. */
const pause = vi.hoisted(() => ({ next: null as null | (() => Promise<unknown>) }));
vi.mock('@/lib/server/iicrc-cec-attempt', async (original) => {
  const real = await original<typeof import('./iicrc-cec-attempt')>();
  return {
    ...real,
    claimSend: async (...args: Parameters<typeof real.claimSend>) => {
      const claim = await real.claimSend(...args);
      const wait = pause.next;
      pause.next = null;
      await wait?.();
      return claim;
    },
  };
});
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
  let attempts: typeof import('./iicrc-cec-attempt');
  let renewals: typeof import('./iicrc-renewal-communication');
  let ids: { learner: string; instructor: string; course: string; enrolment: string };

  beforeAll(async () => {
    await db.connect();
    ({ prisma } = await import('@/lib/prisma'));
    submissions = await import('./iicrc-cec-submission');
    attempts = await import('./iicrc-cec-attempt');
    renewals = await import('./iicrc-renewal-communication');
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
        'SELECT id, status, renewal_status, failure_reason, sent_at, handed_over_at, attempt_id, provider_message_id FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1',
        [ids.enrolment]
      )
    ).rows[0];
  /** The member number the record states, beside the email it says stated it. */
  const kept = async () =>
    (
      await db.query(
        'SELECT iicrc_member_number AS number, email_text_body AS text FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1',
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
  const retry = async () => submissions.retryIicrcCecSubmission((await row()).id);
  /** What the staff list shows, which is also where the buttons take the attempt from. */
  const shown = async () =>
    (await submissions.listIicrcCecSubmissionsForAdmin({ limit: 500 })).find(
      (r) => r.enrollment_id === ids.enrolment
    )!;
  const STAFF = 'staff@pg-test.invalid';
  const answer = async (what: 'sent' | 'not_sent', attempt?: string) =>
    attempts.answerDelivery({
      submissionId: (await row()).id,
      attempt: attempt ?? (await shown()).delivery_attempt,
      answer: what,
      adminEmail: STAFF,
    });
  const notes = async () =>
    (
      await db.query(
        'SELECT n.author_admin_email AS by FROM lms_iicrc_cec_submission_notes n JOIN lms_iicrc_cec_submissions s ON s.id = n.submission_id WHERE s.enrollment_id = $1',
        [ids.enrolment]
      )
    ).rows.map((r) => r.by);
  /** Make the hand-over look this old, as if the process had died then. */
  const age = (minutes: number) =>
    db.query(
      `UPDATE lms_iicrc_cec_submissions SET handed_over_at = now() - make_interval(mins => $2), updated_at = date_trunc('milliseconds', now()) - make_interval(mins => $2), tracked_at = date_trunc('milliseconds', now()) - make_interval(mins => $2) WHERE enrollment_id = $1`,
      [ids.enrolment, minutes]
    );
  /** An unclear email that is due for a check. */
  const unclear = async () => {
    sendEmail.mockResolvedValueOnce(TIMED_OUT);
    expect((await auto()).status).toBe('unconfirmed');
    await age(60);
  };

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
    expect(await answer('not_sent')).toBe('conflict');
    expect(await answer('sent')).toBe('conflict');
    finish({ sent: true, messageId: 'm1' });
    expect((await first).status).toBe('sent');
    expect(toIicrc()).toBe(1);
  });

  it('a send that stops while its files are being made can be tried again', async () => {
    uploadPdf.mockRejectedValueOnce(new Error('upload failed'));
    expect((await auto()).status).toBe('failed');
    expect(await row()).toMatchObject({ status: 'failed', failure_reason: 'preparation_failed' });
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
    ['times out', () => Promise.resolve(TIMED_OUT)],
    ['throws', () => Promise.reject(new Error('gone'))],
  ])('a send that %s is not repeated until staff say it did not go', async (_name, ending) => {
    sendEmail.mockImplementationOnce(ending);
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

    // Two staff members answer at the same time: one answer counts, and one more email goes.
    const both = await Promise.all([answer('not_sent'), answer('not_sent')]);
    expect(both.sort()).toEqual(['conflict', 'recorded']);
    expect(await notes()).toEqual([STAFF]);
    await Promise.all([retry(), retry()]);
    expect(toIicrc()).toBe(2);
    expect((await row()).status).toBe('sent');
    // The first message keeps its own ending, and is not left waiting.
    expect(await log()).toEqual(['failed', 'sent']);
  });

  it('staff can record that an unclear email did go', async () => {
    await unclear();
    const { handed_over_at: handedOver } = await row();
    // Staff can work on the renewal first: neither the wait nor the date sent moves.
    await renewals.updateRenewalSubmissionStatus((await row()).id, 'awaiting_response');
    expect(await answer('sent')).toBe('recorded');
    expect(await row()).toMatchObject({ status: 'sent', sent_at: handedOver });
    expect(await log()).toEqual(['sent']);
    // The same answer again, as after a dropped reply, is accepted and changes nothing.
    expect(await answer('sent')).toBe('recorded');
    expect(await answer('not_sent')).toBe('conflict');
    expect(await notes()).toEqual([STAFF]);
    expect((await retry()).status).toBe('sent');
    expect(toIicrc()).toBe(1);
  });

  it('an answer is not kept without the name of who gave it', async () => {
    await unclear();
    await db.query(
      `ALTER TABLE lms_iicrc_cec_submission_notes ADD CONSTRAINT refuse_note CHECK (author_admin_email <> '${STAFF}')`
    );
    try {
      await expect(answer('sent')).rejects.toThrow();
      expect((await row()).status).toBe('unconfirmed');
    } finally {
      await db.query('ALTER TABLE lms_iicrc_cec_submission_notes DROP CONSTRAINT refuse_note');
    }
    expect(await answer('sent')).toBe('recorded');
    expect(await notes()).toEqual([STAFF]);
  });

  it('an answer about an older email is refused once a newer one has gone', async () => {
    await unclear();
    const older = (await shown()).delivery_attempt;
    expect(await answer('not_sent', older)).toBe('recorded');
    sendEmail.mockResolvedValueOnce(TIMED_OUT);
    expect((await retry()).status).toBe('unconfirmed');
    await age(3);
    // The second tab still shows the first email.
    expect(await answer('not_sent', older)).toBe('conflict');
    expect(await answer('sent', older)).toBe('conflict');
    expect((await retry()).status).toBe('unconfirmed');
    expect(toIicrc()).toBe(2);
  });

  it.each([
    ['is still unclear', TIMED_OUT, 'unconfirmed'],
    ['went', { sent: true, messageId: 'm2' }, 'sent'],
  ])('a late refusal of an older email leaves a newer one that %s', async (_n, newer, status) => {
    let finish = (_: unknown) => {};
    sendEmail.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const first = auto();
    await vi.waitFor(() => expect(toIicrc()).toBe(1));
    await age(3);
    expect(await answer('not_sent')).toBe('recorded');
    sendEmail.mockResolvedValueOnce(newer);
    expect((await retry()).status).toBe(status);
    finish({ sent: false, reason: 'provider_error' });
    // The late sender reports how things stand, not its own old failure.
    expect((await first).status).toBe(status);
    expect((await row()).status).toBe(status);
    expect((await retry()).status).toBe(status);
    expect(toIicrc()).toBe(2);
  });

  it('a late "it went" stops the retry that staff had cleared', async () => {
    let finish = (_: unknown) => {};
    sendEmail.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const first = auto();
    await vi.waitFor(() => expect(toIicrc()).toBe(1));
    await age(3);
    expect(await answer('not_sent')).toBe('recorded');
    uploadPdf.mockImplementationOnce(async () => {
      finish({ sent: true, messageId: 'm1' });
      await first;
      return { url: 'https://files.invalid/certificate.pdf' };
    });
    expect((await retry()).status).toBe('sent');
    expect(await row()).toMatchObject({ status: 'sent', provider_message_id: 'm1' });
    expect(toIicrc()).toBe(1);
  });

  it('a late "it went" for an older email still counts after a newer one was refused', async () => {
    let finish = (_: unknown) => {};
    sendEmail.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const first = auto();
    await vi.waitFor(() => expect(toIicrc()).toBe(1));
    await age(3);
    await answer('not_sent');
    sendEmail.mockResolvedValueOnce({ sent: false, reason: 'provider_error' });
    expect((await retry()).status).toBe('failed');
    finish({ sent: true, messageId: 'm1' });
    expect((await first).status).toBe('sent');
    expect(await row()).toMatchObject({ status: 'sent', provider_message_id: 'm1' });
    expect(await log()).toEqual(['sent', 'failed']);
    expect((await retry()).status).toBe('sent');
    expect(toIicrc()).toBe(2);
  });

  /** One email still on its way after staff have cleared it, and a second one handed over. */
  const lateFirst = async (second: 'running' | 'unclear') => {
    const finish: ((r: unknown) => void)[] = [];
    const hold = () => new Promise((r) => finish.push(r));
    sendEmail.mockImplementationOnce(hold);
    const first = auto();
    await vi.waitFor(() => expect(toIicrc()).toBe(1));
    await age(3);
    expect(await answer('not_sent')).toBe('recorded');
    if (second === 'unclear') sendEmail.mockResolvedValueOnce(TIMED_OUT);
    else sendEmail.mockImplementationOnce(hold);
    const next = retry();
    await vi.waitFor(() => expect(toIicrc()).toBe(2));
    if (second === 'unclear') await next;
    return { first, next, finish };
  };

  it.each([
    { sent: false, reason: 'provider_error' },
    TIMED_OUT,
    { sent: true, messageId: 'm2' },
  ])('an older email that went settles it, however the newer one then ends: %j', async (ending) => {
    const { first, next, finish } = await lateFirst('running');
    finish[0]({ sent: true, messageId: 'm1' });
    expect((await first).status).toBe('sent');
    finish[1](ending);
    expect((await next).status).toBe('sent');
    expect(await row()).toMatchObject({ status: 'sent', provider_message_id: 'm1' });
    expect((await retry()).status).toBe('sent');
    expect((await auto()).status).toBe('sent');
    expect(toIicrc()).toBe(2);
    // The learner hears once.
    await vi.waitFor(() => expect(sendEmail.mock.calls.length).toBe(3));
  });

  it('once an older email is known to have gone, "not sent" about the newer one changes nothing', async () => {
    const { first, finish } = await lateFirst('unclear');
    await age(3);
    const newer = (await shown()).delivery_attempt;
    finish[0]({ sent: true, messageId: 'm1' });
    await first;
    expect(await answer('not_sent', newer)).toBe('conflict');
    expect((await retry()).status).toBe('sent');
    expect(await row()).toMatchObject({ status: 'sent', provider_message_id: 'm1' });
    expect(toIicrc()).toBe(2);
  });

  it('a send known to have gone is found even when the submission says it failed', async () => {
    const { first, finish } = await lateFirst('unclear');
    finish[0]({ sent: true, messageId: 'm1' });
    await first;
    await db.query(
      "UPDATE lms_iicrc_cec_submissions SET status = 'failed', updated_at = tracked_at + interval '1 millisecond', tracked_at = tracked_at + interval '1 millisecond' WHERE enrollment_id = $1",
      [ids.enrolment]
    );
    expect((await retry()).status).toBe('sent');
    expect(await row()).toMatchObject({ status: 'sent', provider_message_id: 'm1' });
    expect(toIicrc()).toBe(2);
  });

  it('the record shows what the email that went said, not what a later try said', async () => {
    let finish = (_: unknown) => {};
    sendEmail.mockImplementationOnce(() => new Promise((r) => (finish = r)));
    const first = auto();
    await vi.waitFor(() => expect(toIicrc()).toBe(1));
    await age(3);
    await answer('not_sent');
    await db.query("UPDATE lms_users SET iicrc_member_number = '999' WHERE id = $1", [ids.learner]);
    sendEmail.mockResolvedValueOnce({ sent: false, reason: 'provider_error' });
    expect((await retry()).status).toBe('failed');
    finish({ sent: true, messageId: 'm1' });
    await first;
    const { rows } = await db.query(
      'SELECT iicrc_member_number AS number, email_text_body AS text FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1',
      [ids.enrolment]
    );
    expect(rows[0].number).toBe('12345');
    expect(rows[0].text).toContain('12345');
    expect(rows[0].text).not.toContain('999');
  });

  it('a send that stood still after it was claimed does not go once staff have cleared another', async () => {
    pause.next = async () => {
      await age(3);
      expect(await answer('not_sent')).toBe('recorded');
      expect((await retry()).status).toBe('sent');
    };
    expect((await auto()).status).toBe('sent');
    expect(toIicrc()).toBe(1);
    expect(await log()).toEqual(['failed', 'sent']);
  });

  it('a send that stood still too long does not go, and can be tried again', async () => {
    const clock = Date.now();
    pause.next = async () => {
      vi.useFakeTimers({ toFake: ['Date'], now: clock + 60_000 });
    };
    try {
      expect((await auto()).status).toBe('failed');
    } finally {
      vi.useRealTimers();
    }
    expect((await row()).failure_reason).toBe('too_late');
    expect(toIicrc()).toBe(0);
    expect((await retry()).status).toBe('sent');
    expect(toIicrc()).toBe(1);
  });

  it('the email is given a deadline well before staff can answer for it', async () => {
    await auto();
    const { notAfter } = sendEmail.mock.calls[0][0].mustNotRepeat;
    expect(notAfter.getTime() - (await row()).handed_over_at.getTime()).toBeLessThan(60_000);
  });

  it('"not sent" removes the mail provider id that went with the claim', async () => {
    await unclear();
    await db.query(
      "UPDATE lms_iicrc_cec_submissions SET provider_message_id = 'm0' WHERE enrollment_id = $1",
      [ids.enrolment]
    );
    expect(await answer('not_sent')).toBe('recorded');
    expect((await row()).provider_message_id).toBeNull();
  });

  it('a renewal marked sent by hand does not stay so once the email is known not to have gone', async () => {
    await unclear();
    await renewals.updateRenewalSubmissionStatus((await row()).id, 'sent');
    await answer('not_sent');
    expect((await row()).renewal_status).toBe('failed');
  });

  it('a "not sent" answer survives a certificate that cannot be made', async () => {
    await unclear();
    await answer('not_sent');
    uploadPdf.mockRejectedValueOnce(new Error('upload failed'));
    expect(await retry()).toMatchObject({ status: 'failed', failureReason: 'preparation_failed' });
    expect((await retry()).status).toBe('sent');
    expect(toIicrc()).toBe(2);
  });

  it.each(['approved', 'rejected', 'completed', 'awaiting_response'] as const)(
    'delivery news never undoes a renewal staff have marked %s',
    async (decision) => {
      await unclear();
      await renewals.updateRenewalSubmissionStatus((await row()).id, decision);
      await answer('not_sent');
      expect((await row()).renewal_status).toBe(decision);
      sendEmail.mockResolvedValueOnce(TIMED_OUT);
      await retry();
      expect((await row()).renewal_status).toBe(decision);
      await age(3);
      await answer('sent');
      expect(await row()).toMatchObject({ status: 'sent', renewal_status: decision });
    }
  );

  it('the member number on file when the email goes is the one sent', async () => {
    uploadPdf.mockImplementationOnce(async () => {
      await db.query("UPDATE lms_users SET iicrc_member_number = '999' WHERE id = $1", [
        ids.learner,
      ]);
      return { url: 'https://files.invalid/certificate.pdf' };
    });
    expect((await auto()).status).toBe('sent');
    expect(toIicrc()).toBe(1);
    const [{ text }] = sendEmail.mock.calls[0];
    expect(text).toContain('999');
    expect(text).not.toContain('12345');
  });

  it('gives up, sending nothing, when the record never settles', async () => {
    let n = 0;
    uploadPdf.mockImplementation(async () => {
      await db.query('UPDATE lms_users SET iicrc_member_number = $2 WHERE id = $1', [
        ids.learner,
        `n${++n}`,
      ]);
      return { url: 'https://files.invalid/certificate.pdf' };
    });
    expect((await auto()).status).toBe('failed');
    expect((await row()).failure_reason).toBe('details_kept_changing');
    expect(toIicrc()).toBe(0);
  });

  it('an old page cannot send, or put back, an old member number', async () => {
    await db.query("UPDATE lms_users SET iicrc_member_number = '999' WHERE id = $1", [ids.learner]);
    await expect(manual()).rejects.toThrow('IICRC_MEMBER_NUMBER_CHANGED');
    const { rows } = await db.query('SELECT iicrc_member_number AS n FROM lms_users WHERE id = $1', [
      ids.learner,
    ]);
    expect(rows).toEqual([{ n: '999' }]);
    expect(toIicrc()).toBe(0);
  });

  it.each([
    ['is cleared', null, 'IICRC_MEMBER_NUMBER_REQUIRED'],
    ['changes', '999', 'IICRC_MEMBER_NUMBER_CHANGED'],
  ])('a staff send stops when the number they saw %s while it is prepared', async (_n, to, code) => {
    uploadPdf.mockImplementationOnce(async () => {
      await db.query('UPDATE lms_users SET iicrc_member_number = $2 WHERE id = $1', [
        ids.learner,
        to,
      ]);
      return { url: 'https://files.invalid/certificate.pdf' };
    });
    await expect(manual()).rejects.toThrow(code);
    expect(toIicrc()).toBe(0);
    expect(await row()).toMatchObject({ status: 'failed', failure_reason: code });
  });

  it('staff cannot retry a report with no member number', async () => {
    sendEmail.mockResolvedValueOnce({ sent: false, reason: 'provider_error' });
    await auto();
    await db.query('UPDATE lms_users SET iicrc_member_number = NULL WHERE id = $1', [ids.learner]);
    await expect(retry()).rejects.toThrow('IICRC_MEMBER_NUMBER_REQUIRED');
    expect(toIicrc()).toBe(1);
  });

  it('a member number too long to be one is refused in words, not by the database', async () => {
    await db.query('UPDATE lms_users SET iicrc_member_number = $2 WHERE id = $1', [
      ids.learner,
      '1'.repeat(33),
    ]);
    expect((await auto()).status).toBe('failed');
    expect(await row()).toMatchObject({ failure_reason: 'IICRC_MEMBER_NUMBER_TOO_LONG' });
    expect((await retry()).detail).toContain('too long');
    expect(toIicrc()).toBe(0);
  });

  it('a failed report for a completion since refunded has nothing left to try', async () => {
    sendEmail.mockResolvedValueOnce({ sent: false, reason: 'provider_error' });
    await auto();
    const { revokeEnrollmentsByPaymentReference } = await import('@/lib/server/stripe-revocation');
    await db.query('UPDATE lms_enrollments SET payment_reference = $1 WHERE id = $2', [
      `pi_${ids.enrolment}`,
      ids.enrolment,
    ]);
    await revokeEnrollmentsByPaymentReference(`pi_${ids.enrolment}`, 'refunded');
    expect(await retry()).toMatchObject({
      status: 'skipped',
      detail: expect.stringContaining('no longer completed'),
    });
    expect((await row()).status).toBe('skipped');
  });

  it('does not say a certificate file was attached when the email only links to it', async () => {
    await auto();
    const { rows } = await db.query(
      'SELECT a.id FROM lms_iicrc_cec_communication_attachments a JOIN lms_iicrc_cec_communications c ON c.id = a.communication_id WHERE c.enrollment_id = $1',
      [ids.enrolment]
    );
    expect(rows).toEqual([]);
    expect(sendEmail.mock.calls[0][0].attachments).toBeUndefined();
  });

  it('a refund while the certificate is being made stops the report', async () => {
    const { revokeEnrollmentsByPaymentReference } = await import('@/lib/server/stripe-revocation');
    await db.query("UPDATE lms_enrollments SET payment_reference = $1 WHERE id = $2", [
      `pi_${ids.enrolment}`,
      ids.enrolment,
    ]);
    uploadPdf.mockImplementationOnce(async () => {
      await revokeEnrollmentsByPaymentReference(`pi_${ids.enrolment}`, 'refunded');
      return { url: 'https://files.invalid/certificate.pdf' };
    });
    await auto();
    expect(await row()).toMatchObject({
      status: 'skipped',
      failure_reason: 'enrolment_not_completed',
    });
    expect(sendEmail).not.toHaveBeenCalled();
  });

  const setNumber = (number: string) =>
    db.query('UPDATE lms_users SET iicrc_member_number = $2 WHERE id = $1', [ids.learner, number]);

  it('a new number is never kept beside the text of an earlier email', async () => {
    sendEmail.mockResolvedValueOnce({ sent: false, reason: 'provider_error' });
    expect((await auto()).status).toBe('failed');
    expect((await kept()).text).toContain('12345');
    await setNumber('999');
    renderPdf.mockRejectedValueOnce(new Error('raw detail'));
    expect(await retry()).toMatchObject({ status: 'failed', failureReason: 'preparation_failed' });
    expect(await kept()).toEqual({ number: '999', text: null });
    expect(await row()).toMatchObject({ attempt_id: null, handed_over_at: null });
  });

  it('"it went" about an older email is refused once a newer one is the one that went', async () => {
    await unclear();
    const first = (await shown()).delivery_attempt;
    expect(await answer('not_sent')).toBe('recorded');
    expect((await retry()).status).toBe('sent');
    expect(await answer('sent', first)).toBe('conflict');
    expect(await answer('sent')).toBe('recorded');
  });

  it('a number changed after the send was claimed is the one that goes', async () => {
    pause.next = () => setNumber('999');
    expect((await auto()).status).toBe('sent');
    expect(toIicrc()).toBe(1);
    expect(sendEmail.mock.calls[0][0].text).toContain('999');
    expect(await log()).toEqual(['failed', 'sent']);
  });

  it('a refund after the send was claimed stops it', async () => {
    pause.next = () =>
      db.query("UPDATE lms_enrollments SET status = 'revoked' WHERE id = $1", [ids.enrolment]);
    expect((await auto()).status).toBe('skipped');
    expect(toIicrc()).toBe(0);
  });

  describe('records left by the older sender', () => {
    const older = async (status: string, extra: Record<string, unknown> = {}) => {
      const data = {
        id: randomUUID(),
        enrollment_id: ids.enrolment,
        student_id: ids.learner,
        course_id: ids.course,
        recipient_email: 'renewals@iicrc.invalid',
        technician_email: 'l@pg-test.invalid',
        status,
        renewal_status: status,
        updated_at: '2026-12-01',
        ...extra,
      };
      const names = Object.keys(data);
      await db.query(
        `INSERT INTO lms_iicrc_cec_submissions (${names}) VALUES (${names.map((_, i) => `$${i + 1}`)})`,
        Object.values(data)
      );
    };

    it.each([
      ['failed', {}],
      ['failed', { provider_message_id: 'm0' }],
      ['pending', {}],
      ['skipped', { email_text_body: 'made before' }],
    ])('%s %o may have gone, so nothing sends it until staff have looked', async (status, extra) => {
      await older(status, extra);
      expect(await shown()).toMatchObject({ status: 'unconfirmed', needs_delivery_check: true });
      const seen = (await shown()).delivery_attempt;
      // Working on the renewal is not a sign that anything is being sent.
      await renewals.updateRenewalSubmissionStatus((await row()).id, 'awaiting_response');
      expect(await shown()).toMatchObject({ needs_delivery_check: true, delivery_attempt: seen });
      expect((await auto()).status).toBe('unconfirmed');
      expect((await retry()).status).toBe('unconfirmed');
      expect((await manual()).status).toBe('unconfirmed');
      expect(toIicrc()).toBe(0);
      expect(await answer('not_sent')).toBe('recorded');
      expect((await retry()).status).toBe('sent');
      expect(toIicrc()).toBe(1);
      expect(await answer('not_sent', seen)).toBe('conflict');
    });

    /** The older server's writes, as it makes them: it knows none of the new columns. */
    const olderServer = async (...statuses: string[]) => {
      for (const status of statuses) {
        await db.query(
          `UPDATE lms_iicrc_cec_submissions SET status = $2, ${status === 'pending' ? 'email_text_body = NULL, ' : ''}updated_at = date_trunc('milliseconds', clock_timestamp()) - interval '3 minutes' WHERE enrollment_id = $1`,
          [ids.enrolment, status]
        );
      }
    };

    it('an older write in the same millisecond as ours is still known as theirs', async () => {
      await unclear();
      await db.query(
        'UPDATE lms_iicrc_cec_submissions SET updated_at = updated_at WHERE enrollment_id = $1',
        [ids.enrolment]
      );
      const { rows } = await db.query(
        'SELECT tracked_at FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1',
        [ids.enrolment]
      );
      expect(rows[0].tracked_at).toBeNull();
    });

    it('an older server cannot retry a report that failed or was tried before', async () => {
      // Its own failure, one of ours, and one left half-way with its text written.
      await older('failed');
      await expect(olderServer('pending')).rejects.toThrow('must be checked first');
      expect(await answer('not_sent')).toBe('recorded');
      await expect(olderServer('pending')).rejects.toThrow('must be checked first');
      await db.query('DELETE FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1', [
        ids.enrolment,
      ]);
      await older('pending', { email_text_body: 'half-way' });
      await expect(olderServer('pending')).rejects.toThrow('must be checked first');
      expect(toIicrc()).toBe(0);
    });

    it('a new record that an older server then sent for may have gone too', async () => {
      vi.stubEnv('IICRC_CEC_AUTO_SUBMIT', 'false');
      expect((await auto()).status).toBe('skipped');
      await olderServer('pending');
      await olderText();
      await olderServer('failed');
      expect(await shown()).toMatchObject({ status: 'unconfirmed', needs_delivery_check: true });
      expect((await retry()).status).toBe('unconfirmed');
      expect(await answer('sent')).toBe('recorded');
      expect(toIicrc()).toBe(0);
    });

    it('an older server writing while ours takes the send is seen, so only it sends', async () => {
      uploadPdf.mockImplementationOnce(async () => {
        await db.query('BEGIN');
        await olderServer('pending');
        setTimeout(() => void db.query('COMMIT'), 500);
        return { url: 'https://files.invalid/certificate.pdf' };
      });
      expect((await auto()).status).toBe('unconfirmed');
      expect(toIicrc()).toBe(0);
    });

    it('a report the older code sent keeps no details from a later try', async () => {
      await older('failed', { iicrc_member_number: '999', email_text_body: 'other email' });
      await db.query(
        `INSERT INTO lms_iicrc_cec_communications (id, submission_id, enrollment_id, student_id, course_id, direction, kind, from_email, to_emails, subject, text_body, delivery_status)
         SELECT $2, id, enrollment_id, student_id, course_id, 'outbound', 'iicrc_submission', 'f', '[]', 's', 'IICRC member number: 12345', 'sent' FROM lms_iicrc_cec_submissions WHERE enrollment_id = $1`,
        [ids.enrolment, randomUUID()]
      );
      expect(await answer('not_sent')).toBe('conflict');
      expect((await auto()).status).toBe('sent');
      expect(toIicrc()).toBe(0);
      expect(await kept()).toEqual({ number: null, text: 'IICRC member number: 12345' });
    });

    it.each(['pending', 'failed', 'sent', 'skipped'])(
      'an older server cannot write %s over an unclear email, so it cannot send it again',
      async (status) => {
        await unclear();
        await expect(olderServer(status)).rejects.toThrow('must be checked first');
        expect((await row()).status).toBe('unconfirmed');
        expect(await answer('sent')).toBe('recorded');
        if (status !== 'sent') {
          await expect(olderServer(status)).rejects.toThrow('has been sent');
          expect((await row()).status).toBe('sent');
        }
      }
    );

    /** The older server's last write before it sends: the email's text, and no status. */
    const olderText = () =>
      db.query(
        "UPDATE lms_iicrc_cec_submissions SET email_text_body = 'theirs', updated_at = clock_timestamp() WHERE enrollment_id = $1",
        [ids.enrolment]
      );

    it.each([
      ['went', { sent: true, messageId: 'm1' }, 'sent'],
      ['is unclear', TIMED_OUT, 'unconfirmed'],
    ])('an older server still making its files stops once our email %s', async (_n, ours, status) => {
      await older('pending');
      expect(await answer('not_sent')).toBe('recorded');
      sendEmail.mockResolvedValueOnce(ours);
      expect((await retry()).status).toBe(status);
      await expect(olderText()).rejects.toThrow('must be checked first');
      expect((await row()).status).toBe(status);
    });

    it('an older server that writes its text first stops ours instead', async () => {
      await older('pending');
      expect(await answer('not_sent')).toBe('recorded');
      await olderText();
      expect((await retry()).status).toBe('unconfirmed');
      expect(toIicrc()).toBe(0);
    });

    it('an older server can still move the renewal along', async () => {
      await auto();
      await db.query(
        "UPDATE lms_iicrc_cec_submissions SET renewal_status = 'approved', updated_at = clock_timestamp() WHERE enrollment_id = $1",
        [ids.enrolment]
      );
      expect(await row()).toMatchObject({ status: 'sent', renewal_status: 'approved' });
    });

    it('the same "it was sent" answer twice is accepted', async () => {
      await older('failed');
      const seen = (await shown()).delivery_attempt;
      expect(await answer('sent', seen)).toBe('recorded');
      expect(await answer('sent', seen)).toBe('recorded');
      expect(await notes()).toEqual([STAFF]);
    });

    it('an answer given before the older server sent once more is refused', async () => {
      await older('pending');
      const seen = (await shown()).delivery_attempt;
      await olderText();
      await olderServer('failed');
      expect(await answer('not_sent', seen)).toBe('conflict');
      expect((await retry()).status).toBe('unconfirmed');
      expect(toIicrc()).toBe(0);
    });

    it('one that did go is settled without inventing a date', async () => {
      await older('failed');
      expect(await answer('sent')).toBe('recorded');
      expect(await row()).toMatchObject({ status: 'sent', sent_at: null });
      expect((await auto()).status).toBe('sent');
      expect(toIicrc()).toBe(0);
    });

    it('one that was skipped before anything was made can simply be sent', async () => {
      await older('skipped', { failure_reason: 'auto_submit_disabled' });
      expect(await shown()).toMatchObject({ status: 'skipped', needs_delivery_check: false });
      expect((await manual()).status).toBe('sent');
      expect(toIicrc()).toBe(1);
    });

    it.each([false, true])('stays on the staff list when newer records fill it, answered: %s', async (answered) => {
      await older('failed', { created_at: '2020-01-01' });
      if (answered) expect(await answer('not_sent')).toBe('recorded');
      const other = randomUUID();
      const course = randomUUID();
      const enrolment = randomUUID();
      await db.query(
        "INSERT INTO lms_courses (id, slug, title, instructor_id, status, price_aud) VALUES ($1, $2, 'Newer', $3, 'published', 0)",
        [course, `newer-${course}`, ids.instructor]
      );
      await db.query(
        "INSERT INTO lms_enrollments (id, student_id, course_id, status) VALUES ($1, $2, $3, 'active')",
        [enrolment, ids.learner, course]
      );
      await older('sent', { id: other, enrollment_id: enrolment, course_id: course });
      try {
        const list = await submissions.listIicrcCecSubmissionsForAdmin({ limit: 1 });
        expect(list.map((r) => r.enrollment_id)).toEqual(
          expect.arrayContaining([enrolment, ids.enrolment])
        );
      } finally {
        await db.query('DELETE FROM lms_iicrc_cec_submissions WHERE id = $1', [other]);
        await db.query('DELETE FROM lms_courses WHERE id = $1', [course]);
      }
    });
  });

  it('the learner receipt says when it is unclear, and leaves the report as sent', async () => {
    sendEmail
      .mockResolvedValueOnce({ sent: true, messageId: 'm1' })
      .mockResolvedValueOnce(TIMED_OUT);
    expect((await auto()).status).toBe('sent');
    await vi.waitFor(async () => {
      const { rows } = await db.query(
        "SELECT delivery_status, failure_reason FROM lms_iicrc_cec_communications WHERE enrollment_id = $1 AND kind = 'technician_receipt'",
        [ids.enrolment]
      );
      expect(rows).toEqual([
        { delivery_status: 'pending', failure_reason: 'delivery_unconfirmed' },
      ]);
    });
    expect((await row()).status).toBe('sent');
  });

  it('test mode, which prints instead of sending, never counts as sent', async () => {
    sendEmail.mockResolvedValue({ sent: true, reason: 'dev_console' });
    expect((await auto()).status).toBe('failed');
    expect(await row()).toMatchObject({ status: 'failed', failure_reason: 'dev_console' });
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('nothing is sent when the message cannot be written down first', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.query(
      `ALTER TABLE lms_iicrc_cec_communications ADD CONSTRAINT refuse_log CHECK (enrollment_id <> '${ids.enrolment}')`
    );
    try {
      expect((await auto()).status).toBe('failed');
      expect(toIicrc()).toBe(0);
    } finally {
      await db.query('ALTER TABLE lms_iicrc_cec_communications DROP CONSTRAINT refuse_log');
    }
    expect((await retry()).status).toBe('sent');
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
    sendEmail.mockResolvedValueOnce(TIMED_OUT);
    await auto();
    await age(60);
    await db.query(
      "UPDATE lms_enrollments SET completed_at = '2020-01-01', first_completed_at = '2020-01-01' WHERE id = $1",
      [ids.enrolment]
    );
    expect((await retry()).status).toBe('unconfirmed');
    expect((await manual()).status).toBe('unconfirmed');
    expect((await row()).status).toBe('unconfirmed');
    expect(toIicrc()).toBe(1);
  });

  it('a slow send does not follow an unclear one that happened while it was preparing', async () => {
    uploadPdf.mockImplementationOnce(async () => {
      sendEmail.mockResolvedValueOnce(TIMED_OUT);
      expect((await auto()).status).toBe('unconfirmed');
      await age(60);
      return { url: 'https://files.invalid/certificate.pdf' };
    });
    expect((await auto()).status).toBe('unconfirmed');
    expect(toIicrc()).toBe(1);
  });

  it('the staff list asks for a check only once the send is no longer running', async () => {
    sendEmail.mockResolvedValueOnce(TIMED_OUT);
    await auto();
    const now = await shown();
    expect(now).toMatchObject({ status: 'unconfirmed', needs_delivery_check: false });
    expect(Date.parse(now.delivery_check_at!)).toBeGreaterThan(Date.now());
    await age(3);
    expect(await shown()).toMatchObject({ needs_delivery_check: true, delivery_check_at: null });
    const [learner] = await renewals.listRenewalSubmissionsForStudent(ids.learner);
    expect(learner.delivery_attempt).toBe((await shown()).delivery_attempt);
    await answer('sent');
    expect((await shown()).needs_delivery_check).toBe(false);
  });
});
