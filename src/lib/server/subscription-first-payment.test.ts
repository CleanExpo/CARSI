import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';

import { BUSINESS_OWNER_PLAN, EXTRA_STAFF_SEAT } from '@/lib/lms/membership-prices';

/**
 * GP-625: without a free trial, Stripe starts a membership as `incomplete` and moves it to `active`
 * when the first charge confirms. Two things must hold while that happens:
 *  - Stripe sends the events in any order, often with the same one-second timestamp, so a late
 *    "created, incomplete" snapshot must not take access away from a member who has paid;
 *  - a second checkout must not take over the row while the first one can still be paid.
 * One rule gives both: a subscription whose first payment has not confirmed never touches the row.
 * Driven through the real webhook handler, reservation code and payment ledger over one small fake
 * database, for each subscription kind.
 */

type Row = Record<string, unknown>;

const USER = 'user-1';
const TEAM = 'team-1';
const SUB = 'sub_gp625_test';
const T0 = 1_790_000_100;

const db = vi.hoisted(() => ({ tables: {} as Record<string, Array<Record<string, unknown>>> }));
const track = vi.hoisted(() => vi.fn());
const live = vi.hoisted(() => ({ subscription: null as unknown }));

vi.mock('@/lib/api/stripe', () => ({
  getStripeClient: () => ({
    subscriptions: { retrieve: async () => live.subscription },
    customers: { retrieve: async () => ({ id: 'cus_gp625', email: null }) },
  }),
}));
vi.mock('@/lib/server/event-attribution', () => ({
  recordAttributedStage: vi.fn(async () => {}),
  tryRecordAttributedStage: vi.fn(async () => {}),
}));
vi.mock('@/lib/server/subscription-analytics', () => ({ trackSubscriptionLifecycleEvent: track }));
vi.mock('@/lib/server/renewal-reminder', () => ({ sendUpcomingRenewalReminder: vi.fn() }));

vi.mock('@/lib/prisma', () => {
  const field = (v: unknown, cond: unknown): boolean => {
    if (cond === null || typeof cond !== 'object') return (v ?? null) === cond;
    const c = cond as { in?: unknown[]; lt?: Date };
    if (c.in) return c.in.includes(v);
    if (c.lt) return v instanceof Date && v.getTime() < c.lt.getTime();
    throw new Error(`unsupported condition ${JSON.stringify(cond)}`);
  };
  const match = (row: Row, where: Row): boolean =>
    Object.entries(where).every(([k, cond]) =>
      k === 'OR' ? (cond as Row[]).some((w) => match(row, w)) : field(row[k], cond)
    );
  const model = (name: string) => {
    const rows = () => (db.tables[name] ??= []);
    const find = (where: Row) => rows().find((r) => match(r, where));
    const insert = (data: Row) => {
      const row = { ...data, updatedAt: new Date() };
      rows().push(row);
      return { ...row };
    };
    const change = (row: Row, data: Row) => ({
      ...Object.assign(row, data, { updatedAt: new Date() }),
    });
    return {
      findUnique: async ({ where }: { where: Row }) => {
        const row = find(where);
        return row ? { ...row } : null;
      },
      create: async ({ data }: { data: Row }) => {
        const owner: Row = 'userId' in data ? { userId: data.userId } : { teamId: data.teamId };
        if (find(owner)) throw Object.assign(new Error('unique'), { code: 'P2002' });
        return insert(data);
      },
      update: async ({ where, data }: { where: Row; data: Row }) => change(find(where)!, data),
      updateMany: async ({ where, data }: { where: Row; data: Row }) => {
        const hit = rows().filter((r) => match(r, where));
        hit.forEach((r) => change(r, data));
        return { count: hit.length };
      },
      upsert: async (a: { where: Row; create: Row; update: Row }) => {
        const row = find(a.where);
        return row ? change(row, a.update) : insert(a.create);
      },
    };
  };
  const names = [
    'lmsUser',
    'lmsTeam',
    'lmsSubscription',
    'lmsTeamSubscription',
    'lmsOrgSubscription',
    'carsiCoachingMonthlySubscription',
    'stripeWebhookEvent',
  ];
  const client: Row = Object.fromEntries(names.map((n) => [n, model(n)]));
  client.$transaction = async (fn: (tx: unknown) => Promise<unknown>) => fn(client);
  return { prisma: client };
});

const { handleSubscriptionEvent } = await import('./subscription-webhook');
const { runGuardedSubscriptionWrite } = await import('./subscription-access-guard');
const { CARSI_COACHING_MONTHLY_CHECKOUT_SOURCE } =
  await import('./carsi-coaching-monthly-checkout');
const {
  CHECKOUT_RESERVATION_TTL_MS,
  CHECKOUT_SESSION_TTL_MS,
  reserveMembershipCheckout,
  reserveOrgCheckout,
  reserveTeamCheckout,
} = await import('./membership-checkout-reservation');

const KINDS = {
  individual: { table: 'lmsSubscription', metadata: { plan: 'pro_annual', carsi_user_id: USER } },
  team: { table: 'lmsTeamSubscription', metadata: { plan: 'business_owner', carsi_team_id: TEAM } },
  org: { table: 'lmsOrgSubscription', metadata: { plan: 'org_monthly', carsi_team_id: TEAM } },
  coaching: {
    table: 'carsiCoachingMonthlySubscription',
    metadata: { source: CARSI_COACHING_MONTHLY_CHECKOUT_SOURCE, carsi_user_id: USER },
  },
};
type Kind = keyof typeof KINDS;
const ALL = Object.keys(KINDS) as Kind[];
const row = (kind: Kind) => db.tables[KINDS[kind].table][0];

const reserve = {
  individual: (now: Date) => reserveMembershipCheckout(USER, now),
  team: (now: Date) => reserveTeamCheckout(TEAM, now),
  org: (now: Date) =>
    reserveOrgCheckout(
      { teamId: TEAM, organisationName: 'Org', contactEmail: 'org@gp625-test.invalid' },
      now
    ),
};
const RESERVED_KINDS = Object.keys(reserve) as Array<keyof typeof reserve>;

/** A yearly Price as Stripe sends it, so the real Teams seat rule reads the items. */
const price = (amountCents: number) => ({
  id: `price_${amountCents}`,
  active: true,
  currency: 'aud',
  unit_amount: amountCents,
  recurring: { interval: 'year', interval_count: 1 },
  billing_scheme: 'per_unit',
  transform_quantity: null,
});
const period = { current_period_end: T0 + 365 * 86_400 };
const EXTRA_SEATS = 4;
const itemsFor = (kind: Kind) =>
  kind === 'team'
    ? [
        { quantity: 1, price: price(BUSINESS_OWNER_PLAN.amountCents), ...period },
        { quantity: EXTRA_SEATS, price: price(EXTRA_STAFF_SEAT.amountCents), ...period },
      ]
    : [{ quantity: 1, ...period }];

const subscription = (kind: Kind, status: string, id = SUB) => ({
  id,
  status,
  customer: 'cus_gp625',
  cancel_at_period_end: false,
  metadata: KINDS[kind].metadata,
  items: { data: itemsFor(kind) },
});
const send = (type: string, object: unknown, created = T0, previous?: Row) =>
  handleSubscriptionEvent({
    id: `evt_${type}`,
    type,
    created,
    data: { object, ...(previous ? { previous_attributes: previous } : {}) },
  } as unknown as Stripe.Event);

/** What Stripe sends for one successful first payment, all inside the same second. */
const firstPayment = (kind: Kind) => ({
  created: () => send('customer.subscription.created', subscription(kind, 'incomplete')),
  updated: () =>
    send('customer.subscription.updated', subscription(kind, 'active'), T0, {
      status: 'incomplete',
    }),
  paid: () =>
    send('invoice.paid', {
      id: 'in_gp625',
      amount_paid: 79_500,
      currency: 'aud',
      billing_reason: 'subscription_create',
      parent: { subscription_details: { subscription: SUB } },
    }),
});
const ORDERS = [
  ['created', 'updated', 'paid'],
  ['created', 'paid', 'updated'],
  ['updated', 'created', 'paid'],
  ['updated', 'paid', 'created'],
  ['paid', 'created', 'updated'],
  ['paid', 'updated', 'created'],
] as const;

async function openCheckout(kind: Kind) {
  if (kind !== 'coaching') expect(await reserve[kind](new Date())).toBe('reserved');
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date((T0 - 60) * 1000) });
  process.env.DATABASE_URL = 'postgresql://offline.invalid/test';
  track.mockClear();
  db.tables = { lmsUser: [{ id: USER }], lmsTeam: [{ id: TEAM }] };
  for (const kind of ALL) db.tables[KINDS[kind].table] = [];
  db.tables.stripeWebhookEvent = [];
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('GP-625: a confirmed first payment keeps access whatever order the events arrive in', () => {
  const cases = ALL.flatMap((kind) =>
    ORDERS.map((order) => ({ kind, order, label: order.join(', ') }))
  );

  it.each(cases)('$kind: $label', async ({ kind, order }) => {
    await openCheckout(kind);
    live.subscription = subscription(kind, 'active');
    const events = firstPayment(kind);
    for (const name of order) await events[name]();

    expect(row(kind).stripeSubscriptionId).toBe(SUB);
    expect(row(kind).status).toBe('active');
    // The seats the team paid for: the owner plus the extra staff.
    if (kind === 'team') expect(row(kind).seatLimit).toBe(1 + EXTRA_SEATS);
  });

  it.each(ALL)('%s: the started event is sent once, when the payment confirms', async (kind) => {
    await openCheckout(kind);
    live.subscription = subscription(kind, 'active');
    const events = firstPayment(kind);
    await events.created();
    expect(track).not.toHaveBeenCalled();
    await events.updated();
    await events.paid();
    await send('customer.subscription.updated', subscription(kind, 'active'), T0 + 5, {
      metadata: {},
    });
    expect(track.mock.calls.map(([e]) => e.event)).toEqual(['subscription_started']);
  });

  it.each(ALL)('%s: a payment that never confirms leaves the row as it was', async (kind) => {
    await openCheckout(kind);
    const before = row(kind) ? { ...row(kind) } : undefined;
    await firstPayment(kind).created();
    await send('customer.subscription.updated', subscription(kind, 'incomplete_expired'), T0 + 82_800, {
      status: 'incomplete',
    });
    await send('customer.subscription.deleted', subscription(kind, 'incomplete_expired'), T0 + 82_800);
    expect(row(kind)).toEqual(before);
    // Nothing started, so nothing lapsed.
    expect(track).not.toHaveBeenCalled();
  });

  it.each(ALL)('%s control: a later real lapse still applies', async (kind) => {
    await openCheckout(kind);
    await firstPayment(kind).updated();
    await send('customer.subscription.updated', subscription(kind, 'past_due'), T0 + 10, {
      status: 'active',
    });
    expect(row(kind).status).toBe('past_due');
  });
});

describe('GP-625: an unpaid snapshot never closes the record of a payment still owed', () => {
  const owed = () => db.tables.stripeWebhookEvent.filter((r) => String(r.id).endsWith(`:${SUB}`));

  it.each(ALL)('%s', async (kind) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { lmsUser, lmsTeam } = db.tables;
    const events = firstPayment(kind);
    // The payment confirms before the membership can be given: no account or team yet, or (org) no
    // organisation row yet. Team kinds ask Stripe to send it again.
    db.tables.lmsUser = [];
    if (kind !== 'org') db.tables.lmsTeam = [];
    await events.updated().catch((e: Error) => expect(e.message).toBe('SUBSCRIPTION_OWNER_PENDING'));
    expect(owed()).toHaveLength(1);
    expect(owed()[0].processedAt ?? null).toBeNull();

    // The owner appears, then the older "created, incomplete" and expiry snapshots arrive late.
    Object.assign(db.tables, { lmsUser, lmsTeam });
    await events.created();
    await send('customer.subscription.updated', subscription(kind, 'incomplete_expired'));
    await send('customer.subscription.deleted', subscription(kind, 'incomplete_expired'));
    expect(row(kind)).toBeUndefined();
    expect(owed()[0].processedAt ?? null).toBeNull();

    // Control: the paid snapshot, sent again, gives the membership and closes the record.
    await openCheckout(kind);
    await events.updated();
    expect(row(kind)).toMatchObject({ stripeSubscriptionId: SUB, status: 'active' });
    expect(owed()).toHaveLength(1);
    expect(owed()[0].processedAt).toBeInstanceOf(Date);
  });
});

describe('GP-625: the store guard holds for a writer that does not come through the webhook', () => {
  const write = async (status: string) => {
    const writer = vi.fn(async () => 'written');
    const link = { linkedSubscriptionId: async () => null, skipped: 'skipped' };
    const result = await runGuardedSubscriptionWrite(SUB, status, link, writer);
    return { result, writes: writer.mock.calls.length };
  };

  it.each(['incomplete', 'incomplete_expired'])('%s: nothing is written', async (status) => {
    expect(await write(status)).toEqual({ result: 'skipped', writes: 0 });
  });

  it('control: active is written', async () => {
    expect(await write('active')).toEqual({ result: 'written', writes: 1 });
  });
});

describe('GP-625: a payment still confirming is not replaced by a second checkout', () => {
  it.each(RESERVED_KINDS)('%s', async (kind) => {
    await openCheckout(kind);
    vi.setSystemTime(T0 * 1000);
    await firstPayment(kind).created();

    const at = (ms: number) => new Date(T0 * 1000 + ms);
    expect(await reserve[kind](at(15_000))).toBe('busy');
    expect(await reserve[kind](at(CHECKOUT_SESSION_TTL_MS))).toBe('busy');
    expect(row(kind).status).toBe('checkout_pending');

    // Once the first session can no longer be paid, the buyer can start again.
    expect(await reserve[kind](at(CHECKOUT_RESERVATION_TTL_MS + 1))).toBe('reserved');
  });
});

describe('GP-625: an unpaid attempt never touches another subscription or checkout', () => {
  const expire = async (kind: Kind, id: string, created: number) => {
    const gone = subscription(kind, 'incomplete_expired', id);
    await send('customer.subscription.updated', gone, created, { status: 'incomplete' });
    await send('customer.subscription.deleted', gone, created);
  };

  it.each(RESERVED_KINDS)('%s: the first attempt expires after its replacement is paid', async (kind) => {
    await openCheckout(kind);
    await firstPayment(kind).created();
    expect(await reserve[kind](new Date(T0 * 1000 + CHECKOUT_RESERVATION_TTL_MS + 1))).toBe('reserved');
    await send('customer.subscription.updated', subscription(kind, 'active', 'sub_replacement'), T0 + 2_500, {
      status: 'incomplete',
    });
    await expire(kind, SUB, T0 + 82_800);
    expect(row(kind)).toMatchObject({ stripeSubscriptionId: 'sub_replacement', status: 'active' });
  });

  it.each(RESERVED_KINDS)('%s: the first attempt expires while its replacement is being paid', async (kind) => {
    await openCheckout(kind);
    await firstPayment(kind).created();
    expect(await reserve[kind](new Date(T0 * 1000 + CHECKOUT_RESERVATION_TTL_MS + 1))).toBe('reserved');
    await expire(kind, SUB, T0 + 82_800);
    expect(row(kind).status).toBe('checkout_pending');
    expect(row(kind).stripeSubscriptionId ?? null).toBeNull();
  });

  it.each(ALL)('%s: a different pending subscription in the same second', async (kind) => {
    await openCheckout(kind);
    await firstPayment(kind).updated();
    await send('customer.subscription.created', subscription(kind, 'incomplete', 'sub_other'));
    expect(row(kind)).toMatchObject({ stripeSubscriptionId: SUB, status: 'active' });
  });
});
