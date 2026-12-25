/**
 * The CARSI Renewal Pack, bought end to end on a REAL PostgreSQL through the real route handlers:
 * checkout -> signed Stripe webhook -> success-page confirm -> refund. Only the network edges are
 * faked (Stripe API client, email, CRM, GA4, Sentry). Follows paid-course-buy-walk.pg.test.ts.
 *
 * What it must prove: one payment gives all 14 classes or none; repeats and races never enrol
 * twice; nobody who already has a class is charged for it; only the buyer can confirm; a refund
 * takes back all 14; and the pack comes off sale if it is not whole.
 */
import { randomUUID } from 'node:crypto';

import { NextRequest } from 'next/server';
import pg from 'pg';
import Stripe from 'stripe';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { currentCecPack } from '@/lib/cec-pack/pack';
import { pgSuiteTarget } from '@/test-utils/pg-disposable';

const DB_URL = process.env.DATABASE_URL?.trim() ?? '';
const TARGET = pgSuiteTarget(process.env);

// Test-only placeholders, not credentials.
const WEBHOOK_SECRET = 'whsec_cec_pack_test_only_placeholder';
const STRIPE_KEY_PLACEHOLDER = 'cec-pack-test-placeholder-not-a-stripe-key';

type UserName =
  | 'buyer'
  | 'racer'
  | 'other'
  | 'holder'
  | 'member'
  | 'seated'
  | 'midway'
  | 'half'
  | 'twice'
  | 'overlap'
  | 'disputed'
  | 'one'
  | 'books'
  | 'lost'
  | 'again';

type FakeSession = {
  id: string;
  url: string;
  customer_email: string;
  metadata: Record<string, string>;
  line_items: Array<{ quantity: number; price_data: { currency: string; unit_amount: number } }>;
  payment_method_types: string[];
  success_url: string;
  cancel_url: string;
};

const stripeFake = vi.hoisted(() => ({
  sessions: new Map<string, Record<string, unknown>>(),
  paid: new Set<string>(),
  prefix: `cs_test_pack_${Math.random().toString(36).slice(2, 8)}`,
}));

vi.mock('@/lib/api/stripe', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/api/stripe')>();
  const asStripe = (s: Record<string, unknown>) => ({
    ...s,
    object: 'checkout.session',
    mode: 'payment',
    payment_status: stripeFake.paid.has(s.id as string) ? 'paid' : 'unpaid',
    amount_total: 40600,
    currency: 'aud',
    payment_intent: `pi_${s.id as string}`,
  });
  const client = {
    paymentIntents: {
      retrieve: async (id: string) => ({ id, object: 'payment_intent', invoice: null }),
    },
    checkout: {
      sessions: {
        create: async (args: Record<string, unknown>) => {
          const id = `${stripeFake.prefix}_${stripeFake.sessions.size + 1}`;
          const session = { ...args, id, url: `https://checkout.stripe.com/c/pay/${id}` };
          stripeFake.sessions.set(id, session);
          return session;
        },
        retrieve: async (id: string) => {
          const s = stripeFake.sessions.get(id);
          if (!s) throw new Error('No such checkout.session');
          return asStripe(s);
        },
        list: async ({ payment_intent }: { payment_intent: string }) => ({
          data: [...stripeFake.sessions.values()]
            .map(asStripe)
            .filter((s) => s.payment_intent === payment_intent),
        }),
      },
    },
  };
  return { ...real, getStripeClient: () => client };
});

const packEmail = vi.hoisted(() => vi.fn(async (_: unknown) => ({ sent: true })));
vi.mock('@/lib/server/transactional-email', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server/transactional-email')>()),
  sendCecPackWelcomeEmail: packEmail,
}));
vi.mock('@/lib/server/crm-enrollment-notify', () => ({ notifyCrmEnrollmentCreated: vi.fn() }));
vi.mock('@/lib/server/ga4-measurement-protocol', () => ({
  sendGa4PurchaseEvent: vi.fn(async () => undefined),
}));
vi.mock('@/lib/server/sentry', () => ({ captureServerError: vi.fn(async () => undefined) }));

if (!TARGET.runnable) {
  describe('CEC pack walk (real PostgreSQL)', () => {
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

describe.runIf(TARGET.runnable)('CARSI Renewal Pack walk (real PostgreSQL)', () => {
  const db = new pg.Client({ connectionString: DB_URL });
  const pack = currentCecPack();
  const run = randomUUID().slice(0, 8);
  const instructor = randomUUID();
  const users = Object.fromEntries(
    [
      'buyer',
      'racer',
      'other',
      'holder',
      'member',
      'seated',
      'midway',
      'half',
      'twice',
      'overlap',
      'disputed',
      'one',
      'books',
      'lost',
      'again',
    ].map((n) => [n, { id: randomUUID(), email: `${n}-${run}@cec-pack.invalid` }])
  ) as Record<UserName, { id: string; email: string }>;
  const courseId = new Map(pack.courseSlugs.map((slug) => [slug, randomUUID()]));

  let checkoutPOST: typeof import('../../../app/api/lms/cec-pack/checkout/route').POST;
  let confirmPOST: typeof import('../../../app/api/lms/cec-pack/confirm/route').POST;
  let courseConfirmPOST: typeof import('../../../app/api/lms/enrollments/confirm/route').POST;
  let guestCompletePOST: typeof import('../../../app/api/lms/enrollments/guest-complete/route').POST;
  let listUnresolvedUnfulfilledPayments: typeof import('@/lib/server/payment-integrity-ledger').listUnresolvedUnfulfilledPayments;
  let webhookPOST: typeof import('../../../app/api/lms/webhooks/stripe/route').POST;
  let sessionClaimsForUserId: typeof import('@/lib/server/lms-auth').sessionClaimsForUserId;
  let signSessionToken: typeof import('@/lib/auth/session-jwt').signSessionToken;
  let prisma: typeof import('@/lib/prisma').prisma;

  beforeAll(async () => {
    vi.stubEnv('STRIPE_SECRET_KEY', STRIPE_KEY_PLACEHOLDER);
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', WEBHOOK_SECRET);
    vi.stubEnv('NEXT_PUBLIC_APP_URL', 'https://carsi.com.au');
    vi.stubEnv('CEC_RENEWAL_PACK_ENABLED', 'true');
    if (!process.env.JWT_SECRET?.trim()) {
      vi.stubEnv('JWT_SECRET', 'cec-pack-test-only-jwt-placeholder-0123456789abcdef');
    }
    await db.connect();
    for (const [id, email] of [
      [instructor, `inst-${run}@cec-pack.invalid`],
      ...Object.values(users).map((u) => [u.id, u.email]),
    ]) {
      await db.query(
        "INSERT INTO lms_users (id, email, hashed_password, role) VALUES ($1, $2, 'x', NULL)",
        [id, email]
      );
    }
    for (const [slug, id] of courseId) {
      // The live catalogue has this one class at $28.97; the pack must still be sold at $406.
      const price = slug.startsWith('introduction-to-creating-a-clean-air') ? 28.97 : 29;
      await db.query(
        "INSERT INTO lms_courses (id, slug, title, instructor_id, status, price_aud, is_free) VALUES ($1, $2, $3, $4, 'published', $5, false)",
        [id, slug, `Class ${slug}`, instructor, price]
      );
      const quiz = randomUUID();
      await db.query(
        "INSERT INTO lms_quizzes (id, course_id, title) VALUES ($1, $2, 'Knowledge check')",
        [quiz, id]
      );
      await db.query(
        'INSERT INTO lms_quiz_questions (id, quiz_id, question_text, options, correct_index) VALUES ($1, $2, \'Q\', \'["a","b"]\', 0)',
        [randomUUID(), quiz]
      );
    }
    ({ POST: checkoutPOST } = await import('../../../app/api/lms/cec-pack/checkout/route'));
    ({ POST: confirmPOST } = await import('../../../app/api/lms/cec-pack/confirm/route'));
    ({ POST: courseConfirmPOST } = await import('../../../app/api/lms/enrollments/confirm/route'));
    ({ POST: guestCompletePOST } =
      await import('../../../app/api/lms/enrollments/guest-complete/route'));
    ({ listUnresolvedUnfulfilledPayments } = await import('@/lib/server/payment-integrity-ledger'));
    ({ POST: webhookPOST } = await import('../../../app/api/lms/webhooks/stripe/route'));
    ({ sessionClaimsForUserId } = await import('@/lib/server/lms-auth'));
    ({ signSessionToken } = await import('@/lib/auth/session-jwt'));
    ({ prisma } = await import('@/lib/prisma'));
  });

  afterEach(() => {
    packEmail.mockClear();
    vi.stubEnv('CEC_RENEWAL_PACK_ENABLED', 'true');
  });

  afterAll(async () => {
    const userIds = [instructor, ...Object.values(users).map((u) => u.id)];
    const courseIds = [...courseId.values()];
    await db
      .query('DELETE FROM stripe_webhook_events WHERE id LIKE $1', [`evt_pack_${run}%`])
      .catch(() => {});
    await db
      .query('DELETE FROM lms_checkout_payments WHERE checkout_session_id LIKE $1', [
        `${stripeFake.prefix}%`,
      ])
      .catch(() => {});
    await db
      .query('DELETE FROM lms_subscriptions WHERE user_id = ANY($1::uuid[])', [userIds])
      .catch(() => {});
    await db
      .query('DELETE FROM lms_teams WHERE owner_id = ANY($1::uuid[])', [userIds])
      .catch(() => {});
    await db.query('DELETE FROM lms_enrollments WHERE course_id = ANY($1::uuid[])', [courseIds]);
    await db.query('DELETE FROM lms_courses WHERE id = ANY($1::uuid[])', [courseIds]);
    await db.query('DELETE FROM lms_users WHERE id = ANY($1::uuid[])', [userIds]);
    await prisma?.$disconnect().catch(() => {});
    await db.end().catch(() => {});
    vi.unstubAllEnvs();
  });

  async function post(
    handler: (r: NextRequest) => Promise<Response>,
    path: string,
    body: unknown,
    userId?: string
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (userId) {
      const claims = await sessionClaimsForUserId(userId);
      headers.cookie = `auth_token=${await signSessionToken(claims!)}`;
    }
    const res = await handler(
      new NextRequest(`https://carsi.com.au${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      })
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  }
  const checkout = (userId?: string, body: unknown = {}) =>
    post(checkoutPOST, '/api/lms/cec-pack/checkout', body, userId);
  const confirm = (sessionId: string, userId?: string) =>
    post(confirmPOST, '/api/lms/cec-pack/confirm', { session_id: sessionId }, userId);
  const lastSession = () => [...stripeFake.sessions.values()].at(-1) as unknown as FakeSession;

  async function openCheckout(userId: string): Promise<FakeSession> {
    const res = await checkout(userId);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    expect(res.body.checkout_url).toBe(lastSession().url);
    return lastSession();
  }

  async function deliver(
    name: string,
    type: string,
    object: Record<string, unknown>,
    secondsFromNow = 0
  ) {
    const payload = JSON.stringify({
      id: `evt_pack_${run}_${name}`,
      object: 'event',
      livemode: false,
      type,
      created: Math.floor(Date.now() / 1000) + secondsFromNow,
      data: { object },
    });
    return webhookPOST(
      new NextRequest('https://carsi.com.au/api/lms/webhooks/stripe', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'stripe-signature': Stripe.webhooks.generateTestHeaderString({
            payload,
            secret: WEBHOOK_SECRET,
          }),
        },
        body: payload,
      })
    );
  }
  const deliverPaid = (name: string, s: FakeSession) =>
    deliver(name, 'checkout.session.completed', {
      id: s.id,
      object: 'checkout.session',
      mode: 'payment',
      payment_status: stripeFake.paid.has(s.id) ? 'paid' : 'unpaid',
      customer_email: s.customer_email,
      amount_total: 40600,
      currency: 'aud',
      metadata: s.metadata,
    });

  const enrolments = async (userId: string) =>
    (
      await db.query<{ slug: string; status: string; payment_reference: string | null }>(
        'SELECT c.slug, e.status, e.payment_reference FROM lms_enrollments e JOIN lms_courses c ON c.id = e.course_id WHERE e.student_id = $1',
        [userId]
      )
    ).rows;
  const active = async (userId: string) =>
    (await enrolments(userId)).filter((e) => e.status === 'active');

  it('one payment gives all 14 classes, once, and one email', async () => {
    const s = await openCheckout(users.buyer.id);
    expect(s.customer_email).toBe(users.buyer.email);
    expect(s.payment_method_types).toEqual(['card']);
    expect(s.line_items).toHaveLength(1);
    expect(s.line_items[0]).toMatchObject({
      quantity: 1,
      price_data: { currency: 'aud', unit_amount: 40600 },
    });
    expect(s.metadata).toMatchObject({
      source: 'carsi-cec-pack',
      course_slug: pack.id,
      purchase_mode: 'pack',
      student_id: users.buyer.id,
    });
    expect(new URL(s.success_url).pathname).toBe('/cec-renewal-pack/success');
    expect(await enrolments(users.buyer.id)).toEqual([]);

    // Not paid yet: neither route gives anything.
    expect((await deliverPaid('unpaid', s)).status).toBe(200);
    expect((await confirm(s.id, users.buyer.id)).status).toBe(409);
    expect(await enrolments(users.buyer.id)).toEqual([]);

    stripeFake.paid.add(s.id);
    expect((await deliverPaid('buyer', s)).status).toBe(200);
    const rows = await active(users.buyer.id);
    expect(rows.map((r) => r.slug).sort()).toEqual([...pack.courseSlugs].sort());
    expect(new Set(rows.map((r) => r.payment_reference))).toEqual(new Set([s.id]));
    expect(packEmail).toHaveBeenCalledTimes(1);

    // The same event again, a second event, and the success page: still 14, still one email.
    expect((await deliverPaid('buyer', s)).status).toBe(200);
    expect((await deliverPaid('buyer_again', s)).status).toBe(200);
    expect(await confirm(s.id, users.buyer.id)).toEqual({
      status: 200,
      body: { ok: true, classes: 14, paid_twice: 0 },
    });
    expect(await enrolments(users.buyer.id)).toHaveLength(14);
    expect(packEmail).toHaveBeenCalledTimes(1);

    const paid = await db.query(
      'SELECT purchase_mode, amount_total_cents, currency FROM lms_checkout_payments WHERE checkout_session_id = $1',
      [s.id]
    );
    expect(paid.rows).toEqual([
      { purchase_mode: 'self', amount_total_cents: 40600, currency: 'aud' },
    ]);
  });

  it('the webhook and the success page at the same moment still give 14 and one email', async () => {
    const s = await openCheckout(users.racer.id);
    stripeFake.paid.add(s.id);
    const [hook, page] = await Promise.all([
      deliverPaid('racer', s),
      confirm(s.id, users.racer.id),
    ]);
    // Either may be asked to retry; between them the classes arrive once.
    expect([200, 500, 503]).toContain(hook.status);
    expect([200, 503]).toContain(page.status);
    if (hook.status !== 200) expect((await deliverPaid('racer', s)).status).toBe(200);
    expect(await active(users.racer.id)).toHaveLength(14);
    expect(packEmail).toHaveBeenCalledTimes(1);
  });

  it('only the buyer can confirm, and only when signed in', async () => {
    const s = [...stripeFake.sessions.values()][0] as unknown as FakeSession;
    expect((await confirm(s.id)).status).toBe(401);
    expect((await confirm(s.id, users.other.id)).status).toBe(404);
    expect((await confirm('not-a-session', users.other.id)).status).toBe(400);
    expect(await enrolments(users.other.id)).toEqual([]);
  });

  it('refuses before payment: signed out, already holds a class, or a member', async () => {
    const before = stripeFake.sessions.size;
    expect((await checkout()).body.code).toBe('sign_in_required');

    await db.query(
      "INSERT INTO lms_enrollments (id, student_id, course_id, status, payment_reference) VALUES ($1, $2, $3, 'active', 'cs_test_earlier')",
      [randomUUID(), users.holder.id, courseId.get(pack.courseSlugs[2]!)]
    );
    const holder = await checkout(users.holder.id);
    expect(holder.status).toBe(409);
    expect(holder.body.code).toBe('already_holds_classes');
    expect(holder.body.held).toHaveLength(1);

    await prisma.lmsSubscription.create({
      data: {
        userId: users.member.id,
        stripeSubscriptionId: `sub_pack_${run}`,
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 90 * 86_400_000),
      } as never,
    });
    const member = await checkout(users.member.id);
    expect(member.status, JSON.stringify(member.body)).toBe(409);
    expect(member.body.code).toBe('included_in_membership');

    // A seat on a paid team covers the whole catalogue too.
    await prisma.lmsTeam.create({
      data: {
        name: 'Pack test team',
        slug: `pack-team-${run}`,
        ownerId: users.seated.id,
        bundleTier: 'starter',
        members: { create: { userId: users.seated.id, role: 'owner' } },
        teamSubscription: {
          create: {
            status: 'active',
            seatLimit: 5,
            currentPeriodEnd: new Date(Date.now() + 90 * 86_400_000),
          },
        },
      },
    });
    const seated = await checkout(users.seated.id);
    expect(seated.status, JSON.stringify(seated.body)).toBe(409);
    expect(seated.body.code).toBe('included_in_membership');
    expect(stripeFake.sessions.size).toBe(before);
  });

  it('ignores a price or class list sent by the browser', async () => {
    const res = await checkout(users.other.id, {
      unit_amount: 1,
      courseSlugs: ['x'],
      student_id: users.buyer.id,
    });
    expect(res.status).toBe(200);
    expect(lastSession().line_items[0]!.price_data.unit_amount).toBe(40600);
    expect(lastSession().metadata.student_id).toBe(users.other.id);
  });

  it('is all or none: a class that cannot be enrolled leaves nothing behind, and a retry completes it', async () => {
    const s = await openCheckout(users.half.id);
    stripeFake.paid.add(s.id);
    const last = courseId.get(pack.courseSlugs[13]!)!;
    // Break the write of the 14th class only, at the database.
    await db.query(
      `ALTER TABLE lms_enrollments ADD CONSTRAINT cec_pack_test_block CHECK (NOT (student_id = '${users.half.id}' AND course_id = '${last}')) NOT VALID`
    );
    try {
      expect((await deliverPaid('half', s)).status).toBeGreaterThanOrEqual(500);
      expect(await enrolments(users.half.id)).toEqual([]);
      expect(packEmail).not.toHaveBeenCalled();
    } finally {
      await db.query('ALTER TABLE lms_enrollments DROP CONSTRAINT cec_pack_test_block');
    }
    expect((await deliverPaid('half', s)).status).toBe(200);
    expect(await active(users.half.id)).toHaveLength(14);
    expect(packEmail).toHaveBeenCalledTimes(1);
  });

  it('a pack already paid for is fulfilled after the pack is taken off sale', async () => {
    const s = await openCheckout(users.midway.id);
    stripeFake.paid.add(s.id);
    vi.stubEnv('CEC_RENEWAL_PACK_ENABLED', '');
    expect((await checkout(users.other.id)).status).toBe(404);
    expect((await deliverPaid('midway', s)).status).toBe(200);
    expect(await active(users.midway.id)).toHaveLength(14);
  });

  const openOnAdminList = async (sessionId: string) =>
    (await listUnresolvedUnfulfilledPayments()).some((r) => r.stripeObjectId === sessionId);

  it('a second paid checkout gives nothing new, so it goes on the admin list and stays there', async () => {
    const first = await openCheckout(users.twice.id);
    const second = await openCheckout(users.twice.id);
    stripeFake.paid.add(first.id).add(second.id);
    expect((await deliverPaid('twice_1', first)).status).toBe(200);
    expect(await openOnAdminList(first.id)).toBe(false);
    expect((await deliverPaid('twice_2', second)).status).toBe(200);
    expect(await openOnAdminList(second.id)).toBe(true);
    // The buyer is told, and opening the page does not clear the record.
    expect((await confirm(second.id, users.twice.id)).body).toMatchObject({
      ok: true,
      paid_twice: 14,
    });
    expect(await openOnAdminList(second.id)).toBe(true);
    // The first payment is still a clean repeat.
    expect((await confirm(first.id, users.twice.id)).body).toMatchObject({ paid_twice: 0 });
    expect(new Set((await active(users.twice.id)).map((e) => e.payment_reference))).toEqual(
      new Set([first.id])
    );
  });

  it('a class bought while the pack checkout was open is flagged as paid for twice', async () => {
    const s = await openCheckout(users.overlap.id);
    for (const n of [5, 6]) {
      await db.query(
        "INSERT INTO lms_enrollments (id, student_id, course_id, status, payment_reference) VALUES ($1, $2, $3, 'active', 'cs_test_single')",
        [randomUUID(), users.overlap.id, courseId.get(pack.courseSlugs[n]!)]
      );
    }
    stripeFake.paid.add(s.id);
    expect((await deliverPaid('overlap', s)).status).toBe(200);
    expect(await active(users.overlap.id)).toHaveLength(14);
    expect(await openOnAdminList(s.id)).toBe(true);
    expect((await confirm(s.id, users.overlap.id)).body).toMatchObject({ paid_twice: 2 });

    // Two classes at $29 are owed. One is not enough; both take it off the list, and it stays off.
    const refunded = (name: string, cents: number) =>
      deliver(name, 'charge.refunded', {
        id: `ch_overlap_${run}`,
        payment_intent: `pi_${s.id}`,
        amount: 40600,
        amount_refunded: cents,
        currency: 'aud',
        metadata: {},
      });
    await refunded('overlap_one_back', 2900);
    expect(await openOnAdminList(s.id)).toBe(true);
    await refunded('overlap_both_back', 5800);
    expect(await openOnAdminList(s.id)).toBe(false);
    await confirm(s.id, users.overlap.id);
    expect((await deliverPaid('overlap_again', s)).status).toBe(200);
    expect(await openOnAdminList(s.id)).toBe(false);
    expect(await active(users.overlap.id)).toHaveLength(14);
  });

  it('a single class paid for after the pack already gave it is flagged, in either route', async () => {
    const slug = pack.courseSlugs[7]!;
    for (const [n, route] of [
      ['late_hook', 'hook'],
      ['late_page', 'page'],
    ] as const) {
      const id = `${stripeFake.prefix}_${n}`;
      const single = {
        id,
        customer_email: users.racer.email,
        metadata: { course_slug: slug, student_id: users.racer.id, purchase_mode: 'self' },
      };
      stripeFake.sessions.set(id, single);
      stripeFake.paid.add(id);
      const status =
        route === 'hook'
          ? (await deliverPaid(n, single as unknown as FakeSession)).status
          : (
              await post(
                courseConfirmPOST,
                '/api/lms/enrollments/confirm',
                { session_id: id },
                users.racer.id
              )
            ).status;
      expect(status).toBe(200);
      expect(await openOnAdminList(id), n).toBe(true);
    }
    expect(await active(users.racer.id)).toHaveLength(14);
  });

  it('still flags a later single class when the pack only had one class left to give', async () => {
    const s = await openCheckout(users.one.id);
    const [last, ...others] = pack.courseSlugs;
    for (const slug of others) {
      await db.query(
        "INSERT INTO lms_enrollments (id, student_id, course_id, status, payment_reference) VALUES ($1, $2, $3, 'active', 'cs_test_single')",
        [randomUUID(), users.one.id, courseId.get(slug)]
      );
    }
    stripeFake.paid.add(s.id);
    expect((await deliverPaid('one', s)).status).toBe(200);
    const id = `${stripeFake.prefix}_one_late`;
    const single = {
      id,
      customer_email: users.one.email,
      metadata: { course_slug: last!, student_id: users.one.id, purchase_mode: 'self' },
    };
    stripeFake.sessions.set(id, single);
    stripeFake.paid.add(id);
    expect((await deliverPaid('one_late', single as unknown as FakeSession)).status).toBe(200);
    expect(await openOnAdminList(id)).toBe(true);
    // The buyer is told, not sent straight past it.
    const page = await post(
      courseConfirmPOST,
      '/api/lms/enrollments/confirm',
      { session_id: id },
      users.one.id
    );
    expect(page.body).toMatchObject({ ok: true, paid_twice: true });
  });

  it('a dispute that lands before the classes do is never lost: listed, and the buyer can open them once won', async () => {
    const s = await openCheckout(users.disputed.id);
    stripeFake.paid.add(s.id);
    const dispute = {
      id: `dp_pack_early_${run}`,
      object: 'dispute',
      payment_intent: `pi_${s.id}`,
      amount: 40600,
      currency: 'aud',
      metadata: {},
    };
    await deliver('early_dispute', 'charge.dispute.created', {
      ...dispute,
      status: 'needs_response',
    });
    expect((await deliverPaid('early_paid', s)).status).toBe(200);
    expect(await enrolments(users.disputed.id)).toEqual([]);
    expect(await openOnAdminList(s.id)).toBe(true);
    const won = await deliver('early_won', 'charge.dispute.closed', { ...dispute, status: 'won' });
    expect(won.status).toBe(200);
    expect(await openOnAdminList(s.id)).toBe(true);
    // Won: the buyer's own page now gives the classes and clears the record.
    expect((await confirm(s.id, users.disputed.id)).body).toMatchObject({
      ok: true,
      paid_twice: 0,
    });
    expect(await active(users.disputed.id)).toHaveLength(14);
    expect(await openOnAdminList(s.id)).toBe(false);
    expect(packEmail).toHaveBeenCalledTimes(1);

    // The old dispute event again, late: the classes stay.
    await deliver('early_dispute_late', 'charge.dispute.created', dispute, -3600);
    expect(await active(users.disputed.id)).toHaveLength(14);
  });

  it('a lost dispute comes off the admin list', async () => {
    const s = await openCheckout(users.lost.id);
    stripeFake.paid.add(s.id);
    const dispute = { id: `dp_lost_${run}`, payment_intent: `pi_${s.id}`, currency: 'aud' };
    await deliver('lost_open', 'charge.dispute.created', { ...dispute, amount: 40600 });
    await deliverPaid('lost_paid', s);
    expect(await openOnAdminList(s.id)).toBe(true);
    await deliver('lost_close', 'charge.dispute.closed', { ...dispute, status: 'lost' });
    expect(await openOnAdminList(s.id)).toBe(false);
    expect(await enrolments(users.lost.id)).toEqual([]);
    // The checkout event again, after the loss: still settled, still no classes.
    await deliverPaid('lost_paid_late', s);
    expect(await openOnAdminList(s.id)).toBe(false);
    expect((await confirm(s.id, users.lost.id)).status).toBe(403);
    expect(await enrolments(users.lost.id)).toEqual([]);
  });

  it('a second payment is judged on its own dates, not those of the first', async () => {
    const [a, b] = [await openCheckout(users.again.id), await openCheckout(users.again.id)];
    stripeFake.paid.add(a.id).add(b.id);
    const money = { amount: 40600, currency: 'aud', metadata: {} };
    await deliverPaid('again_a', a);
    await deliver('again_a_refund', 'charge.refunded', {
      ...money,
      id: `ch_again_${run}`,
      payment_intent: `pi_${a.id}`,
      amount_refunded: 40600,
    });
    await deliverPaid('again_b', b);
    expect(await active(users.again.id)).toHaveLength(14);
    // B was disputed before A was refunded, but Stripe told us late.
    await deliver(
      'again_b_dispute',
      'charge.dispute.created',
      { ...money, id: `dp_again_${run}`, payment_intent: `pi_${b.id}` },
      -600
    );
    expect(await active(users.again.id)).toEqual([]);
  });

  it('a single class disputed before it is given stays listed; a refunded one does not', async () => {
    for (const [n, type, listed] of [
      ['single_dispute', 'charge.dispute.created', true],
      ['single_refund', 'charge.refunded', false],
    ] as const) {
      const id = `${stripeFake.prefix}_${n}`;
      const single = {
        id,
        customer_email: users.member.email,
        metadata: {
          course_slug: pack.courseSlugs[0]!,
          student_id: users.member.id,
          purchase_mode: 'self',
        },
      };
      stripeFake.sessions.set(id, single);
      stripeFake.paid.add(id);
      const reversal = await deliver(`${n}_first`, type, {
        id: `x_${n}_${run}`,
        payment_intent: `pi_${id}`,
        amount: 2900,
        amount_captured: 2900,
        amount_refunded: 2900,
        refunded: true,
        status: 'needs_response',
        currency: 'aud',
        metadata: {},
      });
      expect(reversal.status).toBe(200);
      expect((await deliverPaid(n, single as unknown as FakeSession)).status).toBe(200);
      expect(await enrolments(users.member.id)).toEqual([]);
      expect(await openOnAdminList(id), n).toBe(listed);
    }
  });

  it('the email still goes when the bookkeeping after it fails', async () => {
    const count = vi.spyOn(prisma.lmsEnrollment, 'count').mockRejectedValueOnce(new Error('down'));
    const extra = await openCheckout(users.books.id);
    stripeFake.paid.add(extra.id);
    try {
      expect((await deliverPaid('bookkeeping', extra)).status).toBeGreaterThanOrEqual(500);
    } finally {
      count.mockRestore();
    }
    expect(packEmail).toHaveBeenCalledTimes(1);
    expect((await deliverPaid('bookkeeping', extra)).status).toBe(200);
    expect(packEmail).toHaveBeenCalledTimes(1);
  });

  it('answers a broken request with 400, not a crash', async () => {
    expect(
      (await post(confirmPOST, '/api/lms/cec-pack/confirm', null, users.other.id)).status
    ).toBe(400);
  });

  it('stops the sale when a membership lookup fails, whichever one it is', async () => {
    const before = stripeFake.sessions.size;
    for (const table of [
      'lms_subscriptions',
      'lms_team_members',
      'lms_team_subscriptions',
      'lms_org_subscriptions',
    ]) {
      await db.query(`ALTER TABLE ${table} RENAME TO ${table}_away`);
      try {
        // The team member's checkout reads all four tables.
        expect((await checkout(users.seated.id)).status, table).toBe(503);
      } finally {
        await db.query(`ALTER TABLE ${table}_away RENAME TO ${table}`);
      }
    }
    expect(stripeFake.sessions.size).toBe(before);
  });

  it('a chargeback takes back all 14 and winning it gives them back', async () => {
    const s = [...stripeFake.sessions.values()].find(
      (x) => (x.metadata as Record<string, string>).student_id === users.midway.id
    ) as unknown as FakeSession;
    const dispute = {
      id: `dp_pack_${run}`,
      object: 'dispute',
      payment_intent: `pi_${s.id}`,
      amount: 40600,
      currency: 'aud',
      metadata: {},
    };
    expect(
      (await deliver('dispute', 'charge.dispute.created', { ...dispute, status: 'needs_response' }))
        .status
    ).toBe(200);
    expect(await active(users.midway.id)).toEqual([]);
    expect(
      (await deliver('dispute_won', 'charge.dispute.closed', { ...dispute, status: 'won' })).status
    ).toBe(200);
    expect(await active(users.midway.id)).toHaveLength(14);
    // A full refund always takes access back, even one Stripe dated before the win.
    await deliver(
      'refund_dated_before_win',
      'charge.refunded',
      { ...dispute, amount_captured: 40600, amount_refunded: 40600, refunded: true },
      -3600
    );
    expect(await active(users.midway.id)).toEqual([]);
  });

  it('the single-course confirmation routes give a pack session nothing', async () => {
    const s = await openCheckout(users.other.id);
    stripeFake.paid.add(s.id);
    const one = await post(
      courseConfirmPOST,
      '/api/lms/enrollments/confirm',
      { session_id: s.id, slug: pack.id },
      users.other.id
    );
    const guest = await post(guestCompletePOST, '/api/lms/enrollments/guest-complete', {
      session_id: s.id,
      password: 'pack-walk-password-1',
      full_name: 'Pack Walk',
    });
    expect(one.status).toBeGreaterThanOrEqual(400);
    expect(guest.status).toBeGreaterThanOrEqual(400);
    expect(await enrolments(users.other.id)).toEqual([]);
  });

  it('comes off sale when a class is unpublished or repriced', async () => {
    const id = courseId.get(pack.courseSlugs[0]!);
    await db.query("UPDATE lms_courses SET status = 'draft' WHERE id = $1", [id]);
    expect((await checkout(users.other.id)).status).toBe(503);
    await db.query("UPDATE lms_courses SET status = 'published', price_aud = 59 WHERE id = $1", [
      id,
    ]);
    expect((await checkout(users.other.id)).status).toBe(503);
    await db.query('UPDATE lms_courses SET price_aud = 29 WHERE id = $1', [id]);
    expect((await checkout(users.other.id)).status).toBe(200);
  });

  it('a full refund takes back all 14, and neither route can give them again', async () => {
    const s = [...stripeFake.sessions.values()][0] as unknown as FakeSession;
    const res = await deliver('refund', 'charge.refunded', {
      id: `ch_pack_${run}`,
      object: 'charge',
      payment_intent: `pi_${s.id}`,
      amount: 40600,
      amount_captured: 40600,
      amount_refunded: 40600,
      refunded: true,
      currency: 'aud',
      metadata: {},
    });
    expect(res.status).toBe(200);
    expect(await active(users.buyer.id)).toEqual([]);
    expect(await enrolments(users.buyer.id)).toHaveLength(14);
    expect((await confirm(s.id, users.buyer.id)).status).toBe(403);
    expect((await deliverPaid('after_refund', s)).status).toBe(200);
    expect(await active(users.buyer.id)).toEqual([]);
    expect(await openOnAdminList(s.id)).toBe(false); // refunded: nothing is owed
    // Someone else's pack is untouched.
    expect(await active(users.racer.id)).toHaveLength(14);
  });
});
