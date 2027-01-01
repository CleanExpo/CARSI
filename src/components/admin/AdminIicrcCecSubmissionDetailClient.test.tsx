// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminIicrcCecSubmissionDetailClient } from './AdminIicrcCecSubmissionDetailClient';

/** GP-912: what staff did, and the newest state, are never lost to a slow or failed load. */
const detail = (status: string, needs_delivery_check = false) => ({
  id: 'sub-1',
  student_id: 's1',
  student_name: 'Test Learner',
  course_title: 'Drying',
  recipient_email: 'renewals@example.invalid',
  technician_email: 'learner@example.invalid',
  status,
  needs_delivery_check,
  delivery_attempt: 'attempt-1',
  delivery_check_at: null,
  renewal_status: 'pending',
  cc_emails: [],
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  communications: [],
  notes: [],
});
const reply = (submission: unknown) => new Response(JSON.stringify({ submission }));

describe('IICRC submission page', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('keeps what an answer came to when loading again fails', async () => {
    let loads = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          return new Response(JSON.stringify({ ok: false, detail: 'Mailtrap said no' }));
        }
        if (++loads > 1) throw new Error('offline');
        return reply(detail('unconfirmed', true));
      })
    );
    render(<AdminIicrcCecSubmissionDetailClient submissionId="sub-1" />);
    fireEvent.click(await screen.findByRole('button', { name: /not sent, send it again/ }));
    await screen.findByText('Mailtrap said no');
    await screen.findByText(/may be out of date/);
    expect(screen.queryByText('Test Learner · Drying')).not.toBeNull();
  });

  it('a slow older load does not put back the state from before an answer', async () => {
    const held: ((r: Response) => void)[] = [];
    let loads = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') return Promise.resolve(new Response('{"ok":true}'));
        loads += 1;
        if (loads === 2) return new Promise<Response>((r) => held.push(r));
        return Promise.resolve(reply(loads === 1 ? detail('unconfirmed', true) : detail('sent')));
      })
    );
    render(<AdminIicrcCecSubmissionDetailClient submissionId="sub-1" />);
    const sent = await screen.findByRole('button', { name: 'It was sent' });
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    fireEvent.click(sent);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'It was sent' })).toBeNull());
    held[0](reply(detail('unconfirmed', true)));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('button', { name: 'It was sent' })).toBeNull();
  });
});
