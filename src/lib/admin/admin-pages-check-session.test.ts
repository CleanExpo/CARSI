import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * These admin pages must check the admin session themselves before they read a learner record. The
 * admin layout's refusal is not enough: Next.js renders the page and sends its data beside it.
 *
 * The real pages and the real session check run. The stand-ins are the request's cookies, the
 * database, the question "is this user an admin now?" and the two functions that load learner
 * records. This covers the page functions named below. It does not look for other pages or at
 * generateMetadata, so nothing here flags a NEW admin page that forgets the check.
 */
const mocks = vi.hoisted(() => ({
  cookies: {} as Record<string, string>,
  adminRow: vi.fn(),
  adminNow: vi.fn(),
  dashboard: vi.fn(),
  detail: vi.fn(),
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name in mocks.cookies ? { value: mocks.cookies[name] } : undefined),
  }),
}));
vi.mock('@/lib/prisma', () => ({ prisma: { adminUser: { findUnique: mocks.adminRow } } }));
vi.mock('@/lib/server/current-admin', () => ({ isLmsAdminNow: mocks.adminNow }));
vi.mock('@/lib/admin/admin-dashboard-data', () => ({ getAdminDashboardData: mocks.dashboard }));
vi.mock('@/lib/admin/admin-user-progress', () => ({ getAdminUserDetail: mocks.detail }));

import { ADMIN_COOKIE_NAME, createAdminSessionToken } from '@/lib/admin/admin-auth';
import { signSessionToken } from '@/lib/auth/session-jwt';

import Dashboard from '../../../app/(admin)/admin/page';
import UserDetail from '../../../app/(admin)/admin/users/[userId]/page';
import Users from '../../../app/(admin)/admin/users/page';

const session = (role: string) =>
  signSessionToken({ sub: 'u1', email: `${role}@example.test`, full_name: 'Test', role });

const PAGES: Array<[string, () => Promise<unknown>, ReturnType<typeof vi.fn>]> = [
  ['dashboard', () => Dashboard(), mocks.dashboard],
  ['learner list', () => Users(), mocks.dashboard],
  ['learner detail', () => UserDetail({ params: Promise.resolve({ userId: 'u1' }) }), mocks.detail],
];

beforeEach(() => {
  vi.resetAllMocks();
  // The administrator named in the server's settings needs no account row, so name nobody here.
  vi.stubEnv('ADMIN_EMAIL', '');
  mocks.cookies = {};
  mocks.adminRow.mockResolvedValue({ isActive: true, role: 'admin' });
  mocks.adminNow.mockResolvedValue(true);
  mocks.dashboard.mockResolvedValue({ users: [] });
  mocks.detail.mockResolvedValue({ user: {}, roleNames: [], catalogCourses: [] });
});

afterAll(() => vi.unstubAllEnvs());

describe.each(PAGES)('admin %s', (_name, render, read) => {
  async function expectRefused() {
    expect(await render()).toBeNull();
    expect(read).not.toHaveBeenCalled();
  }

  it('reads nothing for a visitor who is not signed in', async () => {
    await expectRefused();
  });

  it('reads nothing for a signed-in learner', async () => {
    mocks.cookies.auth_token = await session('student');
    await expectRefused();
  });

  it('reads nothing for a forged admin cookie', async () => {
    mocks.cookies[ADMIN_COOKIE_NAME] = 'not-a-signed-token';
    await expectRefused();
  });

  it.each([
    ['removed', null],
    ['deactivated', { isActive: false, role: 'admin' }],
    ['demoted', { isActive: true, role: 'student' }],
  ])('reads nothing for an admin whose account is now %s', async (_state, row) => {
    mocks.adminRow.mockResolvedValue(row);
    mocks.cookies[ADMIN_COOKIE_NAME] = await createAdminSessionToken('admin@example.test');
    await expectRefused();
  });

  it('reads nothing when the account cannot be checked', async () => {
    mocks.adminRow.mockRejectedValue(new Error('database down'));
    mocks.cookies[ADMIN_COOKIE_NAME] = await createAdminSessionToken('admin@example.test');
    await expectRefused();
  });

  it('reads nothing until the check has answered', async () => {
    let answer = (_row: unknown) => {};
    mocks.adminRow.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    mocks.cookies[ADMIN_COOKIE_NAME] = await createAdminSessionToken('admin@example.test');
    const page = render();
    await vi.waitFor(() => expect(mocks.adminRow).toHaveBeenCalled(), { timeout: 10_000 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(read).not.toHaveBeenCalled();

    answer({ isActive: true, role: 'admin' });
    expect(await page).not.toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('opens for a current admin, by admin cookie or by site sign-in', async () => {
    mocks.cookies[ADMIN_COOKIE_NAME] = await createAdminSessionToken('admin@example.test');
    expect(await render()).not.toBeNull();
    mocks.cookies = { auth_token: await session('admin') };
    expect(await render()).not.toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
  });
});
