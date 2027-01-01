import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AgentCatalogue } from '@/lib/seo/agent-markdown';

vi.mock('@/lib/agents/public-catalogue', () => ({
  loadAgentCatalogue: vi.fn(
    async (): Promise<AgentCatalogue> => ({
      available: true,
      courses: [],
      membership: { priceAud: 795, available: false, terms: 'A year of courses.' },
    })
  ),
}));

import { GET, POST } from '../../../app/mcp/route';

const HEADERS = {
  'content-type': 'application/json',
  accept: 'application/json, text/event-stream',
  'x-forwarded-for': '203.0.113.10',
};

function post(body: unknown, headers: Record<string, string> = HEADERS): Promise<Response> {
  return POST(
    new Request('https://carsi.com.au/mcp', {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );
}

describe('POST /mcp', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('answers initialize and tools/list', async () => {
    const init = await post({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'curl', version: '1' } },
    });
    expect(init.status).toBe(200);
    expect(init.headers.get('access-control-allow-origin')).toBe('*');
    const initBody = (await init.json()) as { result: { protocolVersion: string } };
    expect(initBody.result.protocolVersion).toBe('2025-06-18');

    const listed = await post({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const listedBody = (await listed.json()) as { result: { tools: { name: string }[] } };
    expect(listedBody.result.tools.map((tool) => tool.name)).toEqual([
      'list_courses',
      'get_course',
      'get_enrol_link',
      'list_faqs',
    ]);
  });

  it('returns 202 for a notification, 400 for a bad protocol version, and 413 for a huge body', async () => {
    const note = await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
    expect(note.status).toBe(202);
    expect(await note.text()).toBe('');

    const bad = await post(
      { jsonrpc: '2.0', id: 1, method: 'initialize' },
      { ...HEADERS, 'mcp-protocol-version': '1999-01-01' }
    );
    expect(bad.status).toBe(400);

    const huge = await post('x'.repeat(20_000));
    expect(huge.status).toBe(413);
  });

  it('rate limits a caller', async () => {
    const headers = { ...HEADERS, 'x-forwarded-for': '203.0.113.77' };
    let limited = 0;
    for (let i = 0; i < 61; i += 1) {
      const res = await post({ jsonrpc: '2.0', id: i, method: 'ping' }, headers);
      if (res.status === 429) limited += 1;
    }
    expect(limited).toBe(1);
  });

  it('never sends a browser to the internal host address behind the proxy', () => {
    const response = GET(
      new Request('https://localhost:8080/mcp', { headers: { accept: 'text/html' } })
    );
    const location = new URL(response.headers.get('location') ?? '');
    expect(location.pathname).toBe('/mcp-server');
    expect(location.host).not.toBe('localhost:8080');
  });

  it('sends a browser to the human page and refuses a bare GET', async () => {
    const browser = GET(new Request('https://carsi.com.au/mcp', { headers: { accept: 'text/html' } }));
    expect(browser.status).toBe(302);
    expect(browser.headers.get('location')).toContain('/mcp-server');

    const client = GET(
      new Request('https://carsi.com.au/mcp', { headers: { accept: 'text/event-stream' } })
    );
    expect(client.status).toBe(405);
  });
});
