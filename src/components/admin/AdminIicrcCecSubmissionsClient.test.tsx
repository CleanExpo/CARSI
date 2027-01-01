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
  delivery_attempt: 'attempt-1',
  delivery_check_at: null as string | null,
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
    await waitFor(() => expect(posted).toEqual([{ answerFor: 'sub-1', delivery, attempt: 'attempt-1' }]));
  });

  it('a send in progress says so and offers nothing', async () => {
    show(row('unconfirmed'));
    await screen.findByText('sending');
    expect(buttons()).toEqual([]);
  });

  it('an open page asks for the check when it falls due, without a refresh', async () => {
    const sending = { ...row('unconfirmed'), delivery_check_at: new Date().toISOString() };
    const answers = [sending, row('unconfirmed', true)];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ submissions: [answers.shift()] })))
    );
    render(<AdminIicrcCecSubmissionsClient />);
    await screen.findByText('sending');
    await screen.findByRole('button', { name: 'It was sent' }, { timeout: 3000 });
  });

  it('keeps asking when this computer runs ahead of the server, or a load fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const sending = { ...row('unconfirmed'), delivery_check_at: new Date().toISOString() };
    const answers = [sending, sending, null, row('unconfirmed', true)];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        const next = answers.shift();
        if (!next) throw new Error('offline');
        return new Response(JSON.stringify({ submissions: [next] }));
      })
    );
    render(<AdminIicrcCecSubmissionsClient />);
    await screen.findByText('sending');
    for (let i = 0; i < 3; i++) await vi.advanceTimersByTimeAsync(11_000);
    await screen.findByRole('button', { name: 'It was sent' });
    vi.useRealTimers();
  });

  it('says why a send did not go, and keeps saying it after the list is loaded again', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? new Response(JSON.stringify({ ok: false, status: 'failed', detail: 'Mailtrap said no' }))
          : new Response(JSON.stringify({ submissions: [row('failed')] }))
      )
    );
    render(<AdminIicrcCecSubmissionsClient />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    await screen.findByText('Mailtrap said no');
    await waitFor(() => expect(buttons()).toEqual(['Retry']));
    expect(screen.queryByText('Mailtrap said no')).not.toBeNull();
  });

  it('a list that cannot be loaded says so', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    render(<AdminIicrcCecSubmissionsClient />);
    await screen.findByText('Failed to load submissions');
  });

  it.each([
    ['cut off', '{"submissions":[{"id"'],
    ['missing its list', '{}'],
  ])('a reply that is %s keeps the rows and says they may be old', async (_name, broken) => {
    const replies = [JSON.stringify({ submissions: [row('failed')] }), broken];
    vi.stubGlobal('fetch', vi.fn(async () => new Response(replies.shift())));
    render(<AdminIicrcCecSubmissionsClient />);
    await screen.findByText('Test Learner');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await screen.findByText(/may be out of date/);
    expect(screen.queryByText('Test Learner')).not.toBeNull();
    expect(screen.queryByText(/No CEC submissions yet/)).toBeNull();
  });

  it('a first list that cannot be read is not shown as an empty one', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"submiss')));
    render(<AdminIicrcCecSubmissionsClient />);
    await screen.findByText('Failed to load submissions');
    expect(screen.queryByText(/No CEC submissions yet/)).toBeNull();
  });

  it('an answer from the server that cannot be read is not taken as done', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST'
          ? new Response('{"ok":tr')
          : new Response(JSON.stringify({ submissions: [row('failed')] }))
      )
    );
    render(<AdminIicrcCecSubmissionsClient />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    await screen.findByText(/No clear answer from the server/);
  });

  it('a failed send can be retried, with no answer claimed', async () => {
    const posted = show(row('failed'));
    fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(posted).toEqual([{ submissionId: 'sub-1' }]));
  });
});
