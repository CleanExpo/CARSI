// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api/client', () => {
  class ApiClientError extends Error {
    constructor(
      message: string,
      public status: number,
      public payload?: Record<string, unknown>
    ) {
      super(message);
    }
  }
  return { apiClient: api, ApiClientError };
});
const session = vi.hoisted(() => ({ user: { id: 'u1', email: 'member@example.test' } }));
vi.mock('@/components/auth/auth-provider', () => ({ useAuth: () => session }));
vi.mock('next/navigation', () => ({ usePathname: () => '/courses/example' }));
vi.mock('@/lib/lms/enrol-button-membership', async (original) => {
  const real = await original<typeof import('@/lib/lms/enrol-button-membership')>();
  return {
    ...real,
    // Same three attempts, without the real wait between them.
    fetchSubscriptionStatusWithRetries: (
      fetchStatus: Parameters<typeof real.fetchSubscriptionStatusWithRetries>[0]
    ) => real.fetchSubscriptionStatusWithRetries(fetchStatus, 3, 0),
  };
});

import { EnrolButton } from '@/components/lms/EnrolButton';
import { ApiClientError } from '@/lib/api/client';

type Answer = unknown;
function answers(map: { status?: Answer; curriculum?: Answer; prerequisites?: Answer }) {
  api.get.mockImplementation(async (url: string) => {
    const reply = url.includes('/subscription/status')
      ? map.status
      : url.includes('/curriculum')
        ? (map.curriculum ?? new ApiClientError('Not enrolled', 403))
        : url.includes('/prerequisites')
          ? map.prerequisites
          : { payableAud: 120, listPriceAud: 120, isFree: false };
    if (reply instanceof Error) throw reply;
    return reply;
  });
}
const member = { has_subscription: true, status: 'active' };
const nonMember = { has_subscription: false, status: null };
const payButton = () => screen.queryByRole('button', { name: /^Enrol — \$120/ });

describe('EnrolButton and membership', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it('shows a member no price for their own place, and enrols without a checkout', async () => {
    answers({ status: member });
    api.post.mockResolvedValue({ learn_url: '#learn' });
    render(<EnrolButton slug="example" priceAud={120} />);

    fireEvent.click(await screen.findByRole('button', { name: /included in membership/ }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith('/api/lms/subscription/enroll', { slug: 'example' })
    );
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(payButton()).toBeNull();
  });

  it('still sells a member seats for their team at the real price', async () => {
    answers({ status: member });
    api.post.mockResolvedValue({});
    render(<EnrolButton slug="example" priceAud={120} />);

    await screen.findByText('Buying for your team?');
    fireEvent.click(screen.getByRole('button', { name: /team seats — \$(?!0 )/, hidden: true }));

    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/api/lms/checkout',
        expect.objectContaining({ purchase_mode: 'team' })
      )
    );
  });

  it('hides every way to pay when the membership cannot be checked', async () => {
    answers({ status: new ApiClientError('down', 503) });
    render(<EnrolButton slug="example" priceAud={120} />);

    expect(await screen.findByText('To avoid charging you', { exact: false })).toBeTruthy();
    expect(payButton()).toBeNull();
    expect(screen.queryByText('Who is this for?')).toBeNull();
    expect(screen.queryByText(/Quick enrol/)).toBeNull();

    answers({ status: nonMember });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(payButton()).not.toBeNull());
  });

  it('keeps enrolment hidden when the prerequisite check fails, until a retry succeeds', async () => {
    const prerequisites = [{ slug: 'first', title: 'First course' }];
    answers({ status: nonMember, prerequisites: new ApiClientError('down', 500) });
    render(<EnrolButton slug="example" priceAud={120} prerequisites={prerequisites} />);

    expect(await screen.findByText(/couldn.t verify course prerequisites/)).toBeTruthy();
    expect(payButton()).toBeNull();

    answers({ status: nonMember, prerequisites: { locked: false } });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(payButton()).not.toBeNull());
  });

  it('offers Continue to someone already enrolled', async () => {
    answers({ status: nonMember, curriculum: { resume_lesson_id: 'l2' } });
    render(<EnrolButton slug="example" priceAud={120} />);
    expect(await screen.findByRole('button', { name: 'Continue course' })).toBeTruthy();
    expect(payButton()).toBeNull();
  });
});
