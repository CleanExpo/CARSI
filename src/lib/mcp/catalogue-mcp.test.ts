import { describe, expect, it, vi } from 'vitest';

import type { AgentCatalogue } from '@/lib/seo/agent-markdown';

import { handleMcpMessage } from './catalogue-mcp';

const catalogue: AgentCatalogue = {
  available: true,
  membership: {
    priceAud: 795,
    available: true,
    terms: 'A year of published courses for one learner.',
  },
  courses: [
    {
      slug: 'water-damage',
      title: 'Water damage',
      summary: 'A public summary',
      priceAud: 49,
      isFree: false,
      resolvedCecHours: 4,
      cecExpiresOn: '2027-01-01',
    },
  ],
};

const load = vi.fn(async () => catalogue);

function call(method: string, params?: unknown, id: number | string = 1) {
  return handleMcpMessage(
    { jsonrpc: '2.0', id, method, ...(params === undefined ? {} : { params }) },
    'https://carsi.com.au',
    load
  );
}

describe('public catalogue MCP', () => {
  it('answers initialize and lists the four tools', async () => {
    const init = await call('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    });
    expect(init.status).toBe(200);
    const body = init.body as { result: { protocolVersion: string; serverInfo: { name: string } } };
    expect(body.result.protocolVersion).toBe('2025-06-18');
    expect(body.result.serverInfo.name).toBe('carsi-catalogue');

    const listed = await call('tools/list');
    const tools = (listed.body as { result: { tools: { name: string }[] } }).result.tools.map(
      (tool) => tool.name
    );
    expect(tools).toEqual(['list_courses', 'get_course', 'get_enrol_link', 'list_faqs']);
    const annotated = (
      listed.body as { result: { tools: { annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }[] } }
    ).result.tools;
    expect(annotated.every((tool) => tool.annotations?.readOnlyHint === true)).toBe(true);
    expect(annotated.every((tool) => tool.annotations?.destructiveHint === false)).toBe(true);
    expect(load).not.toHaveBeenCalled();
  });

  it('rejects an unknown tool as invalid params', async () => {
    load.mockClear();
    const res = await call('tools/call', { name: 'delete_course', arguments: {} });
    const body = res.body as { error: { code: number; message: string } };
    expect(body.error.code).toBe(-32602);
    expect(body.error.message).toContain('Unknown tool');
    expect(load).not.toHaveBeenCalled();
  });

  it('lists courses, refuses an unknown slug, and returns enrol links', async () => {
    const listed = await call('tools/call', { name: 'list_courses', arguments: {} });
    const result = (listed.body as {
      result: { structuredContent: { courses: { resolvedCecHours: number }[] } };
    }).result.structuredContent;
    expect(result.courses[0]?.resolvedCecHours).toBe(4);
    const text = JSON.stringify(listed.body);
    expect(text).toContain('water-damage');
    expect(text).not.toMatch(/syllabus|contentBody|email|enrollment/i);

    const missing = await call('tools/call', {
      name: 'get_course',
      arguments: { slug: 'no-such-course' },
    });
    const missingBody = missing.body as { result: { isError: boolean } };
    expect(missingBody.result.isError).toBe(true);

    const course = await call('tools/call', {
      name: 'get_enrol_link',
      arguments: { target: 'course', slug: 'water-damage' },
    });
    expect(JSON.stringify(course.body)).toContain('https://carsi.com.au/courses/water-damage/enrol');

    const membership = await call('tools/call', {
      name: 'get_enrol_link',
      arguments: { target: 'membership' },
    });
    expect(JSON.stringify(membership.body)).toContain('https://carsi.com.au/membership/enrol');
  });

  it('answers the Australia CEC question and acknowledges a notification', async () => {
    const faqs = await call('tools/call', { name: 'list_faqs', arguments: {} });
    expect(JSON.stringify(faqs.body)).toContain('Where can I get IICRC CEC hours online in Australia?');

    const note = await handleMcpMessage(
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      'https://carsi.com.au',
      load
    );
    expect(note.status).toBe(202);
    expect(note.body).toBeNull();
  });
});
