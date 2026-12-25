/**
 * WS1-E1 golden path on real PostgreSQL: signed membership webhooks → entitlement →
 * membership enrol → lessons → quiz pass → certificate. Also proves duplicate
 * delivery, out-of-order snapshots, bad signatures, and grace / lapse gates.
 *
 * Stripe network I/O is faked; webhook signature verification is real (test secret).
 * Not run in the unit job — only `npm run test:pg` with CARSI_PG_DISPOSABLE=1.
 */
import { randomUUID } from 'node:crypto';

import { NextRequest } from 'next/server';
import pg from 'pg';
import Stripe from 'stripe';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { pgSuiteTarget } from '@/test-utils/pg-disposable';

const DB_URL = process.env.DATABASE_URL?.trim() ?? '';
const TARGET = pgSuiteTarget(process.env);
const RUNNABLE = TARGET.runnable;

const WEBHOOK_SECRET = 'whsec_membership_golden_test_only';
const STRIPE_KEY_PLACEHOLDER = 'sk_test_membership_golden_placeholder';

vi.mock('@/lib/server/enrollment-email', () => ({
  sendEnrollmentWelcomeEmail: vi.fn(async () => undefined),
}));
vi.mock('@/lib/server/crm-enrollment-notify', () => ({ notifyCrmEnrollmentCreated: vi.fn() }));
vi.mock('@/lib/server/ga4-measurement-protocol', () => ({
  sendGa4PurchaseEvent: vi.fn(async () => undefined),
}));
vi.mock('@/lib/server/sentry', () => ({ captureServerError: vi.fn(async () => undefined) }));
vi.mock('@/lib/server/subscription-analytics', () => ({
  trackSubscriptionLifecycleEvent: vi.fn(async () => undefined),
}));
vi.mock('@/lib/server/event-attribution', () => ({
  tryRecordAttributedStage: vi.fn(async () => undefined),
  recordAttributedStage: vi.fn(async () => undefined),
  persistAttributedRevenueReversal: vi.fn(async () => undefined),
}));

if (!RUNNABLE) {
  describe('membership golden path (real PostgreSQL)', () => {
    const refusal = TARGET.refusal;
    if (refusal) {
      it('refuses: needs a disposable loopback DATABASE_URL (CARSI_PG_DISPOSABLE=1)', () => {
        throw new Error(refusal);
      });
    } else {
      it.skip('runs in CI (E2E job, `npm run test:pg`): no local DATABASE_URL here', () => {});
    }
  });
}

describe.runIf(RUNNABLE)('WS1-E1 membership golden path (real PostgreSQL)', () => {
  const db = new pg.Client({ connectionString: DB_URL });
  const run = randomUUID().slice(0, 8);
  const ids = {
    instructor: randomUUID(),
    member: randomUUID(),
    course: randomUUID(),
    module1: randomUUID(),
    lesson1: randomUUID(),
    lesson2: randomUUID(),
    quiz: randomUUID(),
  };
  const slug = `gp-membership-golden-${run}`;
  const memberEmail = `member-${run}@membership-golden.invalid`;
  const subId = `sub_golden_${run}`;
  const PERIOD_END = Math.floor(Date.UTC(2026, 6, 1, 0, 0, 0) / 1000);

  let webhookPOST: typeof import('../../../app/api/lms/webhooks/stripe/route').POST;
  let enrollPOST: typeof import('../../../app/api/lms/subscription/enroll/route').POST;
  let statusGET: typeof import('../../../app/api/lms/subscription/status/route').GET;
  let signSessionToken: typeof import('@/lib/auth/session-jwt').signSessionToken;
  let enrollmentService: typeof import('@/lib/server/enrollment-service');
  let prisma: typeof import('@/lib/prisma').prisma;

  function buildSubscription(status: string) {
    return {
      id: subId,
      object: 'subscription',
      status,
      customer: `cus_golden_${run}`,
      cancel_at_period_end: false,
      metadata: { carsi_user_id: ids.member, plan: 'pro_annual' },
      items: { data: [{ current_period_end: PERIOD_END }] },
    };
  }

  beforeAll(async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', STRIPE_KEY_PLACEHOLDER);
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', WEBHOOK_SECRET);
    vi.stubEnv('SUBSCRIPTIONS_ENABLED', 'true');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://carsi.com.au');
    if (!process.env.JWT_SECRET?.trim()) {
      vi.stubEnv('JWT_SECRET', 'gp-membership-golden-test-jwt-placeholder-0123456789ab');
    }

    await db.connect();
    await db.query(
      "INSERT INTO lms_users (id, email, hashed_password, role, full_name) VALUES ($1, $2, 'x', 'student', 'Golden Member'), ($3, $4, 'x', NULL, NULL)",
      [ids.member, memberEmail, ids.instructor, `inst-${run}@golden.invalid`]
    );
    await db.query(
      "INSERT INTO lms_courses (id, slug, title, instructor_id, status, price_aud, is_free) VALUES ($1, $2, 'Membership golden course', $3, 'published', 495, false)",
      [ids.course, slug, ids.instructor]
    );
    await db.query(
      "INSERT INTO lms_modules (id, course_id, title, order_index) VALUES ($1, $2, 'Module', 0)",
      [ids.module1, ids.course]
    );
    await db.query(
      "INSERT INTO lms_lessons (id, module_id, title, content_type, content_body, order_index) VALUES ($1, $3, 'Reading', 'text', 'Body', 0), ($2, $3, 'Quiz lesson', 'quiz', '', 1)",
      [ids.lesson1, ids.lesson2, ids.module1]
    );
    await db.query("INSERT INTO lms_quizzes (id, course_id, title) VALUES ($1, $2, 'Check')", [
      ids.quiz,
      ids.course,
    ]);
    await db.query('UPDATE lms_lessons SET content_body = $1 WHERE id = $2', [
      ids.quiz,
      ids.lesson2,
    ]);

    ({ POST: webhookPOST } = await import('../../../app/api/lms/webhooks/stripe/route'));
    ({ POST: enrollPOST } = await import('../../../app/api/lms/subscription/enroll/route'));
    ({ GET: statusGET } = await import('../../../app/api/lms/subscription/status/route'));
    ({ signSessionToken } = await import('@/lib/auth/session-jwt'));
    enrollmentService = await import('@/lib/server/enrollment-service');
    ({ prisma } = await import('@/lib/prisma'));
  });

  afterAll(async () => {
    await db
      .query('DELETE FROM stripe_webhook_events WHERE id LIKE $1', [`evt_golden_${run}%`])
      .catch(() => {});
    await db
      .query('DELETE FROM lms_lesson_progress WHERE student_id = $1', [ids.member])
      .catch(() => {});
    await db
      .query('DELETE FROM lms_quiz_attempts WHERE student_id = $1', [ids.member])
      .catch(() => {});
    await db
      .query('DELETE FROM lms_enrollments WHERE student_id = $1', [ids.member])
      .catch(() => {});
    await db
      .query('DELETE FROM lms_subscriptions WHERE user_id = $1', [ids.member])
      .catch(() => {});
    await db.query('DELETE FROM lms_courses WHERE id = $1', [ids.course]).catch(() => {});
    await db
      .query('DELETE FROM lms_users WHERE id = ANY($1::uuid[]) OR lower(email) = $2', [
        [ids.instructor, ids.member],
        memberEmail,
      ])
      .catch(() => {});
    await prisma?.$disconnect().catch(() => {});
    await db.end().catch(() => {});
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  async function deliverWebhook(
    type: string,
    object: Record<string, unknown>,
    eventId: string,
    createdUnix: number
  ) {
    const payload = JSON.stringify({
      id: eventId,
      object: 'event',
      livemode: false,
      type,
      created: createdUnix,
      data: { object },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
    return webhookPOST(
      new NextRequest('https://carsi.com.au/api/lms/webhooks/stripe', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'stripe-signature': signature },
        body: payload,
      })
    );
  }

  async function memberCookie() {
    const token = await signSessionToken({
      sub: ids.member,
      email: memberEmail,
      role: 'student',
    });
    return `auth_token=${token}`;
  }

  async function subscriptionRow() {
    const r = await db.query<{ status: string; status_event_at: Date | null }>(
      'SELECT status, status_event_at FROM lms_subscriptions WHERE user_id = $1',
      [ids.member]
    );
    return r.rows[0] ?? null;
  }

  async function enrollAsMember() {
    return enrollPOST(
      new NextRequest('https://carsi.com.au/api/lms/subscription/enroll', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          cookie: await memberCookie(),
        },
        body: JSON.stringify({ slug }),
      })
    );
  }

  it('trialing webhook → status → enrol → quiz pass → certificate', async () => {
    const created = await deliverWebhook(
      'customer.subscription.created',
      buildSubscription('trialing'),
      `evt_golden_${run}_created`,
      1_780_000_000
    );
    expect(created.status).toBe(200);
    expect(await subscriptionRow()).toMatchObject({ status: 'trialing' });

    const status = await statusGET(
      new NextRequest('https://carsi.com.au/api/lms/subscription/status', {
        headers: { cookie: await memberCookie() },
      })
    );
    const statusBody = (await status.json()) as { has_subscription: boolean; status: string };
    expect(statusBody.has_subscription).toBe(true);
    expect(statusBody.status).toBe('trialing');

    const enrol = await enrollAsMember();
    expect(enrol.status).toBe(200);
    const enrolBody = (await enrol.json()) as { ok: boolean; included_in_membership: boolean };
    expect(enrolBody).toMatchObject({ ok: true, included_in_membership: true });

    const enr = await db.query<{ id: string }>(
      'SELECT id FROM lms_enrollments WHERE student_id = $1 AND course_id = $2',
      [ids.member, ids.course]
    );
    const enrollmentId = enr.rows[0]!.id;

    await enrollmentService.patchLessonProgress({
      studentId: ids.member,
      lessonId: ids.lesson1,
      enrollmentId,
      courseId: ids.course,
      completed: true,
    });

    await db.query(
      "INSERT INTO lms_quiz_attempts (id, quiz_id, student_id, score_percent, passed, answers) VALUES ($1, $2, $3, 100, true, '{}'::jsonb)",
      [randomUUID(), ids.quiz, ids.member]
    );

    await enrollmentService.patchLessonProgress({
      studentId: ids.member,
      lessonId: ids.lesson2,
      enrollmentId,
      courseId: ids.course,
      completed: true,
    });

    const completed = await db.query<{ status: string }>(
      'SELECT status FROM lms_enrollments WHERE id = $1',
      [enrollmentId]
    );
    expect(completed.rows[0]!.status).toBe('completed');

    await enrollmentService.markCertificateIssued(enrollmentId);
    const cert = await db.query<{ certificate_issued_at: Date | null }>(
      'SELECT certificate_issued_at FROM lms_enrollments WHERE id = $1',
      [enrollmentId]
    );
    expect(cert.rows[0]!.certificate_issued_at).not.toBeNull();
  });

  it('rejects a webhook with an invalid signature', async () => {
    const payload = JSON.stringify({
      id: `evt_golden_${run}_badsig`,
      object: 'event',
      type: 'customer.subscription.updated',
      created: 1_780_000_100,
      data: { object: buildSubscription('active') },
    });
    const res = await webhookPOST(
      new NextRequest('https://carsi.com.au/api/lms/webhooks/stripe', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'stripe-signature': 'bad' },
        body: payload,
      })
    );
    expect(res.status).toBe(400);
  });

  it('dedupes the same event id on replay', async () => {
    const eventId = `evt_golden_${run}_dup`;
    const first = await deliverWebhook(
      'customer.subscription.updated',
      buildSubscription('active'),
      eventId,
      1_780_000_200
    );
    expect(first.status).toBe(200);
    const replay = await deliverWebhook(
      'customer.subscription.updated',
      buildSubscription('active'),
      eventId,
      1_780_000_200
    );
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({ status: 'duplicate' });
    const rows = await db.query('SELECT id FROM stripe_webhook_events WHERE id = $1', [eventId]);
    expect(rows.rows).toHaveLength(1);
  });

  it('does not resurrect canceled membership from a stale active snapshot', async () => {
    const freshMember = randomUUID();
    const freshSub = `sub_stale_${run}`;
    await db.query(
      "INSERT INTO lms_users (id, email, hashed_password, role) VALUES ($1, $2, 'x', 'student')",
      [freshMember, `stale-${run}@golden.invalid`]
    );
    const subObject = (status: string, memberId: string, sub: string) => ({
      id: sub,
      object: 'subscription',
      status,
      customer: `cus_stale_${run}`,
      cancel_at_period_end: false,
      metadata: { carsi_user_id: memberId, plan: 'pro_annual' },
      items: { data: [{ current_period_end: PERIOD_END }] },
    });

    await deliverWebhook(
      'customer.subscription.created',
      subObject('trialing', freshMember, freshSub),
      `evt_golden_${run}_stale_created`,
      1_000
    );
    await deliverWebhook(
      'customer.subscription.deleted',
      subObject('canceled', freshMember, freshSub),
      `evt_golden_${run}_stale_deleted`,
      3_000
    );
    await deliverWebhook(
      'customer.subscription.updated',
      subObject('active', freshMember, freshSub),
      `evt_golden_${run}_stale_late_active`,
      2_000
    );

    const row = await db.query<{ status: string }>(
      'SELECT status FROM lms_subscriptions WHERE user_id = $1',
      [freshMember]
    );
    expect(row.rows[0]!.status).toBe('canceled');

    await db.query('DELETE FROM lms_subscriptions WHERE user_id = $1', [freshMember]);
    await db.query('DELETE FROM lms_users WHERE id = $1', [freshMember]);
  });

  it('blocks new enrolment when past_due is beyond grace; allows inside grace', async () => {
    const graceMember = randomUUID();
    const graceSub = `sub_grace_${run}`;
    await db.query(
      "INSERT INTO lms_users (id, email, hashed_password, role) VALUES ($1, $2, 'x', 'student')",
      [graceMember, `grace-${run}@golden.invalid`]
    );
    const periodEnd = new Date('2026-01-01T00:00:00Z');
    const periodUnix = Math.floor(periodEnd.getTime() / 1000);
    const sub = {
      id: graceSub,
      object: 'subscription',
      status: 'past_due',
      customer: `cus_grace_${run}`,
      cancel_at_period_end: false,
      metadata: { carsi_user_id: graceMember, plan: 'pro_annual' },
      items: { data: [{ current_period_end: periodUnix }] },
    };
    await deliverWebhook(
      'customer.subscription.updated',
      sub,
      `evt_golden_${run}_past_due`,
      1_780_100_000
    );

    const token = await signSessionToken({
      sub: graceMember,
      email: `grace-${run}@golden.invalid`,
      role: 'student',
    });
    const cookie = `auth_token=${token}`;

    vi.setSystemTime(new Date('2026-01-05T12:00:00Z'));
    const inGrace = await enrollPOST(
      new NextRequest('https://carsi.com.au/api/lms/subscription/enroll', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ slug }),
      })
    );
    expect(inGrace.status).toBe(200);

    vi.setSystemTime(new Date('2026-01-15T12:00:00Z'));
    const lapsed = await enrollPOST(
      new NextRequest('https://carsi.com.au/api/lms/subscription/enroll', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ slug }),
      })
    );
    expect(lapsed.status).toBe(403);
    const lapsedBody = (await lapsed.json()) as { reason: string };
    expect(lapsedBody.reason).toBe('lapsed');

    vi.useRealTimers();
    await db
      .query('DELETE FROM lms_enrollments WHERE student_id = $1', [graceMember])
      .catch(() => {});
    await db.query('DELETE FROM lms_subscriptions WHERE user_id = $1', [graceMember]);
    await db.query('DELETE FROM lms_users WHERE id = $1', [graceMember]);
  });
});
