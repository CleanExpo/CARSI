import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ create: vi.fn(), updateMany: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { lmsSubscription: db } }));

import { grantedMembershipEnd, recordGrantedMembership } from './membership-grant-record';

const NOW = new Date('2026-12-31T02:00:00.000Z');
const END = new Date('2027-12-31T02:00:00.000Z');

beforeEach(() => {
  vi.resetAllMocks();
  db.create.mockResolvedValue({});
});

describe('grantedMembershipEnd', () => {
  it('is twelve calendar months later, and 29 February lands on 28 February', () => {
    expect(grantedMembershipEnd(NOW)).toEqual(END);
    expect(grantedMembershipEnd(new Date('2028-02-29T10:00:00.000Z'))).toEqual(
      new Date('2029-02-28T10:00:00.000Z')
    );
  });
});

describe('recordGrantedMembership', () => {
  it('creates a granted row that ends in 12 months, never an open-ended active one', async () => {
    await expect(recordGrantedMembership('u1', NOW)).resolves.toEqual({
      kind: 'recorded',
      currentPeriodEnd: END,
    });
    expect(db.create.mock.calls[0][0].data).toMatchObject({
      userId: 'u1',
      status: 'granted',
      currentPeriodEnd: END,
      stripeSubscriptionId: null,
    });
    expect(db.updateMany).not.toHaveBeenCalled();
  });

  it('takes over only rows that are not live, plus an earlier grant', async () => {
    db.create.mockRejectedValue({ code: 'P2002' });
    db.updateMany.mockResolvedValue({ count: 1 });
    await expect(recordGrantedMembership('u1', NOW)).resolves.toMatchObject({ kind: 'recorded' });

    const where = db.updateMany.mock.calls[0][0].where;
    expect(where.userId).toBe('u1');
    expect(where.OR).toContainEqual({ status: 'granted' });
    expect(JSON.stringify(where)).not.toMatch(/"active"|"trialing"/);
  });

  it('keeps a live paid membership', async () => {
    db.create.mockRejectedValue({ code: 'P2002' });
    db.updateMany.mockResolvedValue({ count: 0 });
    await expect(recordGrantedMembership('u1', NOW)).resolves.toEqual({ kind: 'kept_existing' });
  });

  it('throws on any other database error', async () => {
    db.create.mockRejectedValue(new Error('connection refused'));
    await expect(recordGrantedMembership('u1', NOW)).rejects.toThrow('connection refused');
  });
});
