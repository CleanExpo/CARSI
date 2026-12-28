import { loadAgentCatalogue } from '@/lib/agents/public-catalogue';
import { getPublicSiteUrl } from '@/lib/env/public-url';
import { getAppOrigin } from '@/lib/server/app-url';
import { applyRateLimit, clientIpFrom } from '@/lib/rate-limit';
import { handleMcpMessage, MCP_PROTOCOL_VERSIONS } from '@/lib/mcp/catalogue-mcp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Max-Age': '86400',
};

const LIMIT = 60;
const WINDOW_MS = 60_000;
const MAX_BODY = 16_384;

function json(status: number, body: unknown, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  });
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: CORS });
}

/** Browsers land on the human page. MCP clients use POST. */
export function GET(request: Request): Response {
  const accept = request.headers.get('accept') ?? '';
  if (accept.includes('text/html') && !accept.includes('text/event-stream')) {
    // Never request.url: behind the host's proxy it is https://localhost:8080 (GP-700).
    return Response.redirect(new URL('/mcp-server', getAppOrigin()), 302);
  }
  return json(
    405,
    { error: 'This MCP server accepts POST JSON-RPC only. See https://carsi.com.au/mcp-server' },
    { Allow: 'POST, OPTIONS' }
  );
}

export async function POST(request: Request): Promise<Response> {
  const ip = clientIpFrom(request.headers.get('x-forwarded-for'), request.headers.get('x-real-ip'));
  const limit = applyRateLimit(`mcp:${ip}`, LIMIT, WINDOW_MS);
  if (!limit.ok) {
    const retry = Math.max(1, Math.ceil((limit.resetAt - Date.now()) / 1000));
    return json(
      429,
      { error: 'Too many requests. Try again shortly.' },
      { 'Retry-After': String(retry) }
    );
  }

  const version = request.headers.get('mcp-protocol-version');
  if (version && !(MCP_PROTOCOL_VERSIONS as readonly string[]).includes(version)) {
    return json(400, { error: 'Unsupported MCP-Protocol-Version.' });
  }

  const accept = request.headers.get('accept');
  if (
    accept &&
    !accept.includes('application/json') &&
    !accept.includes('text/event-stream') &&
    !accept.includes('*/*')
  ) {
    return json(406, { error: 'Accept must include application/json or text/event-stream.' });
  }

  const declared = Number(request.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY) {
    return json(413, { error: 'Request body is too large.' });
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY) {
    return json(413, { error: 'Request body is too large.' });
  }

  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return json(400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32700, message: 'Parse error' },
    });
  }
  if (Array.isArray(message)) {
    return json(400, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32600, message: 'Send one JSON-RPC message at a time.' },
    });
  }

  try {
    const result = await handleMcpMessage(message, getPublicSiteUrl(), () => loadAgentCatalogue());
    if (result.status === 202 || result.body == null) {
      return new Response(null, { status: 202, headers: { ...CORS, 'Cache-Control': 'no-store' } });
    }
    return json(result.status, result.body);
  } catch (error) {
    console.error('[mcp] request failed', error);
    return json(500, {
      jsonrpc: '2.0',
      id: null,
      error: { code: -32603, message: 'Internal error' },
    });
  }
}
