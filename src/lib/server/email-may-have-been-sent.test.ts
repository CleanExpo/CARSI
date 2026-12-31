import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendEmail } from './email';

/**
 * GP-912: "not sent" and "no answer" are different. A caller that must not send twice may retry the
 * first and must check the second.
 */
const failure = (code: string) =>
  Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error(code), { code }) });

describe('sendEmail says when an unsent email may have gone', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('EMAIL_DEV_CONSOLE', '');
    vi.stubEnv('MAILTRAP_API_KEY', 'test-only');
    vi.stubGlobal('fetch', fetchMock.mockReset());
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const message = { to: 'a@example.invalid', subject: 's', html: 'h' };
  const send = (notAfter = new Date(Date.now() + 5000)) =>
    sendEmail({ ...message, mustNotRepeat: { notAfter } });

  it.each([
    ['no answer in time', new DOMException('timed out', 'TimeoutError')],
    ['a connection dropped part-way', failure('ECONNRESET')],
  ])('%s: may have gone', async (_name, error) => {
    fetchMock.mockRejectedValue(error);
    expect(await send()).toEqual({ sent: false, reason: 'send_failed', mayHaveBeenSent: true });
  });

  it.each([
    'ENOTFOUND',
    'EAI_AGAIN',
    'ECONNREFUSED',
    'ENETUNREACH',
    'EHOSTUNREACH',
    'UND_ERR_CONNECT_TIMEOUT',
  ])('%s, never connected: did not go', async (code) => {
    fetchMock.mockRejectedValue(failure(code));
    expect(await send()).toEqual({ sent: false, reason: 'send_failed' });
  });

  it('a server error from the provider: may have gone', async () => {
    fetchMock.mockImplementation(async () => new Response('bad gateway', { status: 502 }));
    expect(await send()).toEqual({ sent: false, reason: 'provider_error', mayHaveBeenSent: true });
  });

  it.each([
    ['cut off', '{"success":fals'],
    ['empty', ''],
    ['a web page', '<html>Down for maintenance</html>'],
    ['null', 'null'],
    ['a yes to nothing', '{}'],
  ])('an answer that is %s is not an acceptance: may have gone', async (_name, body) => {
    fetchMock.mockResolvedValue(new Response(body, { status: 200 }));
    expect(await send()).toEqual({ sent: false, reason: 'provider_error', mayHaveBeenSent: true });
  });

  it('an answer that breaks off while being read: may have gone', async () => {
    const body = new ReadableStream({ start: (c) => c.error(new Error('gone')) });
    fetchMock.mockResolvedValue(new Response(body, { status: 200 }));
    expect(await send()).toEqual({ sent: false, reason: 'provider_error', mayHaveBeenSent: true });
  });

  it.each([
    ['a refusal', new Response('{"errors":["bad address"]}', { status: 400 })],
    ['success: false', new Response('{"success":false}', { status: 200 })],
  ])('%s: did not go', async (_name, response) => {
    fetchMock.mockResolvedValue(response);
    expect(await send()).toEqual({ sent: false, reason: 'provider_error' });
  });

  it.each([[{}], [[{ id: 1 }]], ['m1'], [[42]], [['  ']]])(
    'message ids of %j are not an acceptance on their own: may have gone',
    async (message_ids) => {
      fetchMock.mockResolvedValue(new Response(JSON.stringify({ message_ids })));
      expect(await send()).toEqual({ sent: false, reason: 'provider_error', mayHaveBeenSent: true });
    }
  );

  it('test mode never hides an email that may have gone, or says one went', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    fetchMock.mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));
    expect(await send()).toMatchObject({ sent: false, mayHaveBeenSent: true });
    fetchMock.mockResolvedValueOnce(new Response('bad gateway', { status: 502 }));
    expect(await send()).toMatchObject({ sent: false, mayHaveBeenSent: true });
    fetchMock.mockRejectedValueOnce(failure('ENOTFOUND'));
    expect(await send()).toEqual({ sent: false, reason: 'send_failed' });
  });

  it('nothing goes after its deadline', async () => {
    expect(await send(new Date(Date.now() - 1))).toEqual({ sent: false, reason: 'send_failed' });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('every other sender is answered as before', async () => {
    const plain = () => sendEmail(message);
    fetchMock.mockResolvedValueOnce(new Response('', { status: 200 }));
    expect(await plain()).toEqual({ sent: true });
    fetchMock.mockResolvedValueOnce(new Response('bad gateway', { status: 502 }));
    expect(await plain()).toEqual({ sent: false, reason: 'provider_error' });
    fetchMock.mockRejectedValueOnce(new DOMException('timed out', 'TimeoutError'));
    expect(await plain()).toEqual({ sent: false, reason: 'send_failed' });
  });

  it('an id too long to keep does not lose that the email went', async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ success: true, message_ids: ['m'.repeat(200)] }))
    );
    expect(await send()).toEqual({ sent: true });
  });

  it('accepted: sent', async () => {
    fetchMock.mockResolvedValue(new Response('{"success":true,"message_ids":["m1"]}'));
    expect(await send()).toEqual({ sent: true, messageId: 'm1' });
  });
});
