// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminIicrcCecSubmissionsClient } from './AdminIicrcCecSubmissionsClient';

/** GP-912: an email that may have reached the IICRC is never one click away from being repeated. */
const row = (status: string, needs_delivery_check = false) => ({
  id: 'sub-1',
  enrollment_id: 'e1',
  student_id: 's1',
  student_name: 'Test Learner',
  student_email: 'learner@example.invalid',
  course_title: 'Drying',
  course_slug: 'drying',
  status,
  needs_delivery_check,
  renewal_status: 'pending',
  initiated_by_admin_email: null,
  communication_count: 0,
  cec_hours: 1,
  iicrc_discipline: null,
  iicrc_member_number: null,
  recipient_email: 'renewals@example.invalid',
  sent_at: null,
  failure_reason: null,
  provider_message_id: null,
  created_at: '2026-12-01T00:00:00.000Z',
});

function show(submission: ReturnType<typeof row>) {
  const posted: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'POST') posted.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ submissions: [submission] }), { status: 200 });
    })
  );
  render(<AdminIicrcCecSubmissionsClient />);
  return posted;
}

const buttons = () =>
  screen
    .getAllByRole('button')
    .map((b) => b.textContent)
    .filter((t) => /retry|sent/i.test(t ?? ''));

describe('IICRC submissions list', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it.each([
    ['It was sent', 'sent'],
    ['It was not sent, send it again', 'not_sent'],
  ])('an unclear email asks what staff found: "%s"', async (label, delivery) => {
    const posted = show(row('unconfirmed', true));
    await screen.findByText(/may already have reached the IICRC/);
    expect(buttons()).toEqual(['It was sent', 'It was not sent, send it again']);
    fireEvent.click(screen.getByRole('button', { name: label }));
    await waitFor(() => expect(posted).toEqual([{ submissionId: 'sub-1', delivery }]));
  });

  it('a send in progress says so and offers nothing', async () => {
    show(row('unconfirmed'));
    await screen.findByText('sending');
    expect(buttons()).toEqual([]);
  });

  it('a failed send can be retried, with no answer claimed', async () => {
    const posted = show(row('failed'));
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(posted).toEqual([{ submissionId: 'sub-1' }]));
  });
});
