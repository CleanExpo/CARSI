import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { lmsSubscription: db } }));

import { getMemberDashboardState } from './member-dashboard-state';

const NOW = new Date();
const MINUTE = 60_000;

function row(status: string, over: Record<string, unknown> = {}) {
  return { status, currentPeriodEnd: null, cancelAtPeriodEnd: false, updatedAt: NOW, ...over };
}

beforeEach(() => {
  vi.stubEnv('DATABASE_URL', 'postgresql://test:test@127.0.0.1:5432/test');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  db.findUnique.mockReset();
});

describe('getMemberDashboardState', () => {
  it.each([
    ['no membership row', null, 'none'],
    ['active', row('active'), 'member'],
    ['trialing', row('trialing'), 'member'],
    ['cancelled', row('canceled'), 'lapsed'],
    ['unpaid', row('unpaid'), 'lapsed'],
    ['checkout just opened', row('checkout_pending'), 'pending'],
    [
      'checkout abandoned an hour ago',
      row('checkout_pending', { updatedAt: new Date(NOW.getTime() - 60 * MINUTE) }),
      'none',
    ],
    ['first payment unfinished', row('incomplete'), 'pending'],
    ['unrecognised status', row('something_new'), 'unavailable'],
    [
      'granted, still running',
      row('granted', { currentPeriodEnd: new Date(NOW.getTime() + 60 * MINUTE) }),
      'member',
    ],
    [
      'granted, ended',
      row('granted', { currentPeriodEnd: new Date(NOW.getTime() - MINUTE) }),
      'lapsed',
    ],
  ])('%s', async (_name, stored, expected) => {
    db.findUnique.mockResolvedValue(stored);
    await expect(getMemberDashboardState('u1', NOW)).resolves.toBe(expected);
  });

  it('a failed lookup is unavailable, not "you have no membership"', async () => {
    db.findUnique.mockRejectedValue(new Error('connection refused'));
    await expect(getMemberDashboardState('u1', NOW)).resolves.toBe('unavailable');
  });
});
