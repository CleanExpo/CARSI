// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import AdminContactsPage from '../../../app/(admin)/admin/contacts/page';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** GP-912: "please try again" would send the person the same reply twice. */
it('a reply that may already have gone says so, instead of asking staff to try again', async () => {
  const contact = {
    id: 'c1',
    first_name: 'Q',
    last_name: 'Q',
    email: 'q@example.invalid',
    message: 'Hello',
    status: 'new',
    created_at: '2026-12-01T00:00:00.000Z',
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? new Response('{"detail":"It may already have been sent."}', { status: 409 })
        : new Response(JSON.stringify({ items: [contact] }))
    )
  );
  render(<AdminContactsPage />);
  fireEvent.click(await screen.findByRole('button', { name: /^reply/i }));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Hi' } });
  fireEvent.click(screen.getByRole('button', { name: /^send/i }));
  await screen.findByText('It may already have been sent.');
  expect(screen.queryByText(/try again/)).toBeNull();
});
