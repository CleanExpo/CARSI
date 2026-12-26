/**
 * Which public URL, under Accept: text/markdown, becomes a markdown document,
 * stays HTML, or is a real 404.
 *
 * Rewrites are the pages an agent is asked to read. Every other real page
 * stays HTML. A path that is not a page becomes a markdown 404.
 */
import { SITE_PAGE_PATTERNS } from './site-page-patterns';

export type MarkdownDecision =
  | { kind: 'rewrite'; pathname: string }
  | { kind: 'passthrough' }
  | { kind: 'not-found'; path: string };

const SLUG = '([a-z0-9]+(?:-[a-z0-9]+)*)';

const REWRITES: { re: RegExp; to: (match: RegExpMatchArray) => string }[] = [
  { re: /^\/$/, to: () => '/md/home' },
  { re: /^\/courses$/, to: () => '/md/courses' },
  { re: new RegExp(`^/courses/${SLUG}/enrol$`, 'i'), to: (m) => `/md/enrol/${m[1].toLowerCase()}` },
  { re: new RegExp(`^/courses/${SLUG}$`, 'i'), to: (m) => `/md/courses/${m[1].toLowerCase()}` },
  { re: /^\/(?:pricing|subscribe|membership(?:\/enrol)?)$/, to: () => '/md/membership' },
  {
    re: /^\/(?:iicrc-cec-courses|iicrc-cec-hours-online-australia)$/,
    to: () => '/md/cec',
  },
];

function patternToRegExp(pattern: string): RegExp {
  const body = pattern
    .split('/')
    .map((segment) => {
      if (!segment) return '';
      if (/^\[[^\]]+\]$/.test(segment)) return '[^/]+';
      return segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    })
    .join('/');
  return new RegExp(`^${body}$`, 'i');
}

let compiled: RegExp[] | null = null;

function pagePatterns(): RegExp[] {
  if (!compiled) compiled = SITE_PAGE_PATTERNS.map(patternToRegExp);
  return compiled;
}

export function normalizePathname(pathname: string): string {
  const path = pathname.split('?')[0]?.split('#')[0] ?? '/';
  if (path.length > 1 && path.endsWith('/')) return path.slice(0, -1);
  return path || '/';
}

/**
 * A `.md` URL is the same document as its HTML page, whatever Accept says.
 * `/index.md` and `/llms.md` are the homepage. Anything else that is not a
 * markdown page (a citation pack, for example) returns null so the file can
 * be served as-is.
 */
export function markdownFileRewrite(pathname: string): string | null {
  const path = normalizePathname(pathname);
  if (!path.endsWith('.md')) return null;
  const bare = path === '/index.md' || path === '/llms.md' ? '/' : path.slice(0, -3) || '/';
  const decision = classifyMarkdownPath(bare);
  return decision.kind === 'rewrite' ? decision.pathname : null;
}

/** The `.md` twin of a page that has a markdown document, or null. */
export function markdownAlternatePath(pathname: string): string | null {
  const path = normalizePathname(pathname);
  if (classifyMarkdownPath(path).kind !== 'rewrite') return null;
  return path === '/' ? '/index.md' : `${path}.md`;
}

export function classifyMarkdownPath(
  pathname: string,
  patterns: readonly string[] = SITE_PAGE_PATTERNS
): MarkdownDecision {
  const path = normalizePathname(pathname);
  if (path === '/md' || path.startsWith('/md/') || path === '/mcp' || path.startsWith('/mcp/')) {
    return { kind: 'passthrough' };
  }
  for (const rewrite of REWRITES) {
    const match = rewrite.re.exec(path);
    if (match) return { kind: 'rewrite', pathname: rewrite.to(match) };
  }
  const regs = patterns === SITE_PAGE_PATTERNS ? pagePatterns() : patterns.map(patternToRegExp);
  if (regs.some((re) => re.test(path))) return { kind: 'passthrough' };
  return { kind: 'not-found', path };
}
