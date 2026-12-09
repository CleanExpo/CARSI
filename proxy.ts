import { NextRequest, NextResponse } from 'next/server';

import { updateSession } from '@/lib/api/middleware';
import {
  CATALOG_PUBLISHED_SLUGS,
  cachedCourseSlugLookup,
  courseAssetDecision,
  hasStaffSession,
} from '@/lib/courses/course-asset-access';
import { isAttributionCaptureEnabled } from '@/lib/server/attribution-capture-flag';
import { withFirstTouchCookie } from '@/lib/server/first-touch-capture';
import { withPartnerRefCookie } from '@/lib/server/partner-referral-cookie';
import { MARKDOWN_CONTENT_TYPE, markdownNotFoundBody } from '@/lib/seo/agent-markdown';
import { prefersMarkdown } from '@/lib/seo/accept-markdown';
import { classifyMarkdownPath, markdownAlternatePath, markdownFileRewrite, normalizePathname } from '@/lib/seo/markdown-path';
import { lookupCourseSlugInDatabase, renamedCourseRedirect } from '@/lib/seo/renamed-course-slugs';

/** Course publication state for course files. Only closed answers are cached (see the module). */
const courseFileLookup = cachedCourseSlugLookup(lookupCourseSlugInDatabase);

export async function proxy(request: NextRequest) {
  // A catalogue twin such as /courses/<slug>/enrol.md is not a file in public/courses.
  // It has to be rewritten before the course-file check, which would otherwise treat
  // the address as a course asset and skip the markdown document.
  const mdFile = markdownFileRewrite(request.nextUrl.pathname);
  if (mdFile) {
    const url = request.nextUrl.clone();
    url.pathname = mdFile;
    return finish(request, NextResponse.rewrite(url));
  }

  // GP-730: files under public/courses/<folder>/ are public only for a published course (the same
  // database rule as the course page). A draft's field tools and diagrams are served to staff
  // only; everyone else gets the same 404 as an address that never existed.
  const courseAsset = await courseAssetDecision(request.nextUrl.pathname, {
    lookup: courseFileLookup,
    isStaff: () => hasStaffSession(request.cookies),
    // The seed answers only where no database exists (local runs, CI). With a database
    // configured, a failed lookup refuses rather than trusting the seed.
    seedWhenNoDatabase: process.env.DATABASE_URL?.trim() ? undefined : CATALOG_PUBLISHED_SLUGS,
  });
  if (courseAsset === 'refuse') {
    return new NextResponse('Not Found', {
      status: 404,
      headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
  // Staff reviewing a draft: never let a shared cache keep the file for the next visitor.
  if (courseAsset === 'serve-private') {
    return NextResponse.next({
      headers: { 'Cache-Control': 'private, no-store', Vary: 'Cookie' },
    });
  }
  // A published course's file is served as before, with no session or attribution work: static
  // files never ran the proxy until the course-file matcher below was added.
  if (courseAsset === 'serve') return NextResponse.next();

  const renamed = await renamedCourseRedirect(request, lookupCourseSlugInDatabase);
  if (renamed) {
    return finish(request, renamed);
  }

  // An agent that asks for markdown gets a markdown document for the pages it is
  // told to read, and a markdown 404 for a path that is not a page. A browser
  // Accept list that prefers HTML is unchanged. The rewrite is handled again by
  // this proxy as /md/*, which is a passthrough, so session cookies still run.
  // A .md path that was not a catalogue twin is a real file (the citation pack,
  // the agent skill). Negotiating it would 404 before that file is served.
  const path = normalizePathname(request.nextUrl.pathname);
  if (!path.endsWith('.md') && prefersMarkdown(request.headers.get('accept'))) {
    const decision = classifyMarkdownPath(request.nextUrl.pathname);
    if (decision.kind === 'not-found') {
      return new NextResponse(markdownNotFoundBody(decision.path), {
        status: 404,
        headers: {
          'Content-Type': MARKDOWN_CONTENT_TYPE,
          Vary: 'Accept',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (decision.kind === 'rewrite') {
      const url = request.nextUrl.clone();
      url.pathname = decision.pathname;
      // Same partner-cookie path as an HTML response. A rewrite is still a response.
      return finish(request, NextResponse.rewrite(url));
    }
  }

  return finish(request, await updateSession(request));
}

function finish(request: NextRequest, response: NextResponse): NextResponse {
  // GP-767: a partner link (`?ref=ccw`) records the partner for 30 days. Always on: it credits a
  // partner for a sale, and an unknown ref does nothing.
  const withPartner = withPartnerRefCookie(request, response);
  // First-touch attribution (dark unless ATTRIBUTION_CAPTURE_ENABLED). Read per request, so it
  // also covers prerendered pages, whose render-time flag reads are frozen at build.
  const out = isAttributionCaptureEnabled() ? withFirstTouchCookie(request, withPartner) : withPartner;
  return withDiscoveryHeaders(request, out);
}

/**
 * Pages that negotiate HTML and markdown must not be stored as one CDN object.
 * Cloudflare caches by URL and keeps a single Vary list that does not split on
 * Accept, so the cached HTML was served to agents. The origin still negotiates.
 */
function withDiscoveryHeaders(request: NextRequest, response: NextResponse): NextResponse {
  const path = normalizePathname(request.nextUrl.pathname);
  if (classifyMarkdownPath(path).kind === 'rewrite') {
    const parts = (response.headers.get('Vary') ?? '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    if (!parts.some((part) => part.toLowerCase() === 'accept')) parts.push('Accept');
    response.headers.set('Vary', parts.join(', '));
    response.headers.set('CDN-Cache-Control', 'no-store');
    const alt = markdownAlternatePath(path);
    const links = ['</sitemap.xml>; rel="sitemap"'];
    if (alt) links.push(`<${alt}>; rel="alternate"; type="text/markdown"`);
    if (!response.headers.has('Link')) response.headers.set('Link', links.join(', '));
  }
  return response;
}

export const config = {
  matcher: [
    /*
     * Run middleware on all application routes except static assets and API routes.
     * API auth is handled by dedicated route handlers.
     */
    '/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\.[^/]+$).*)',
    /*
     * GP-730: course files under public/courses/<folder>/ (field tools, diagrams, packs). The
     * pattern above skips every path with a file extension, so these need their own entry; the
     * proxy serves them publicly only for a published course. `:path+` with no fixed folder
     * segment so `/courses/<folder>%2F<file>` (one raw segment, decoded to a real file by the
     * static server) still reaches the proxy and is refused.
     */
    '/courses/:path+',
    /*
     * .md twins (/index.md, /pricing.md, /courses/<slug>.md). The pattern above
     * skips every path with a file extension, so these need their own entry.
     * The proxy rewrites the catalogue twins and lets other .md files through.
     */
    '/((?!_next/static|_next/image).+\\.md)',
  ],
};
