/**
 * JWT Authentication Middleware
 *
 * Validates JWT tokens and handles protected routes.
 */

import { NextResponse, type NextRequest } from 'next/server';

import { ADMIN_COOKIE_NAME } from '@/lib/admin/admin-constants';
import { isLmsClaimsAllowedAdminPanel } from '@/lib/admin/admin-panel-access';
import { isValidAdminSessionCookie } from '@/lib/admin/admin-session-edge';
import {
  SESSION_SENTINEL_COOKIE,
  SESSION_SENTINEL_MAX_AGE,
  sessionSentinelAction,
  sessionSentinelCookieOptions,
} from '@/lib/auth/session-sentinel';
import type { SessionClaims } from '@/lib/auth/session-jwt';
import { verifySessionToken } from '@/lib/auth/session-jwt';
import { internalToolsEnabled, isInternalToolPath } from '@/lib/internal-tools';
import { buildContentSecurityPolicy, isStrictCspPath } from '@/lib/security/csp';
import { getAppOrigin } from '@/lib/server/app-url';

interface User {
  id: string;
  email: string;
  roles?: string[];
  is_active?: boolean;
}

/**
 * Verify JWT in Edge middleware without a same-origin fetch. On DigitalOcean and other hosts,
 * internal fetch from middleware to `/api/auth/me` often fails or returns 401, which incorrectly
 * sent users back to `/login?next=...` after a successful login.
 */
async function verifyToken(token: string): Promise<User | null> {
  const claims = await verifySessionToken(token);
  if (!claims) return null;
  return {
    id: claims.sub,
    email: claims.email,
    roles: [claims.role],
    is_active: true,
  };
}

/**
 * Update session and handle authentication
 */
/** Legacy WordPress / marketing paths → dashboard student area. */
function legacyStudentRedirect(pathname: string): string | null {
  if (pathname === '/student') return '/dashboard/student';
  if (pathname.startsWith('/student/')) {
    return `/dashboard${pathname}`;
  }
  return null;
}

export async function updateSession(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  const studentRedirect = legacyStudentRedirect(pathname);
  if (studentRedirect) {
    const url = request.nextUrl.clone();
    url.pathname = studentRedirect;
    return NextResponse.redirect(url, 308);
  }

  // Per-route CSP. Authenticated app routes (already dynamic) get a STRICT nonce
  // policy with no 'unsafe-inline'; public/marketing routes keep the relaxed
  // policy so they remain statically generated. The nonce is propagated on the
  // request header so Next applies it to its own scripts on the strict routes.
  const nonce = crypto.randomUUID();
  const isDev = process.env.NODE_ENV === 'development';
  // Env-only on purpose: the CSP must not be shaped by the request's Host header.
  const appOrigin = getAppOrigin();
  const strict = isStrictCspPath(pathname);
  const csp = buildContentSecurityPolicy({ nonce, isDev, appOrigin, strict });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);

  const token = request.cookies.get('auth_token')?.value;

  let user: User | null = null;
  if (token) {
    user = await verifyToken(token);

    if (!user) {
      response.cookies.delete('auth_token');
      response.cookies.delete('carsi_token');
    }
  }

  // Keep the script-readable session sentinel in step with the verified session, so an
  // anonymous browser knows not to ask /api/auth/me (GP-547, break 12). Only a change is
  // written, so ordinary responses carry no Set-Cookie.
  const requestHasSentinel = request.cookies.get(SESSION_SENTINEL_COOKIE)?.value === '1';
  const sentinelAction = sessionSentinelAction(Boolean(user), requestHasSentinel);
  if (sentinelAction !== 'keep') {
    response.cookies.set(SESSION_SENTINEL_COOKIE, sentinelAction === 'set' ? '1' : '', {
      ...sessionSentinelCookieOptions(process.env.NODE_ENV === 'production'),
      maxAge: sentinelAction === 'set' ? SESSION_SENTINEL_MAX_AGE : 0,
    });
  }

  /** Public credential verify — no login required (Phase 1). */
  function isPublicCredentialVerifyPath(pathname: string): boolean {
    return (
      /^\/dashboard\/credentials\/[^/]+(\/?)$/.test(pathname) ||
      /^\/verify\/credential\/[^/]+(\/?)$/.test(pathname)
    );
  }

  if (isInternalToolPath(pathname) && !internalToolsEnabled()) {
    const url = request.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }

  const isAdminPath = pathname.startsWith('/admin');

  const adminSessionValid =
    isAdminPath &&
    (await isValidAdminSessionCookie(request.cookies.get(ADMIN_COOKIE_NAME)?.value));

  if (isAdminPath && user && !adminSessionValid) {
    const claims: SessionClaims = {
      sub: user.id,
      email: user.email,
      full_name: 'User',
      role: user.roles?.[0] ?? 'student',
    };
    if (!isLmsClaimsAllowedAdminPanel(claims)) {
      const url = request.nextUrl.clone();
      url.pathname = '/dashboard/student';
      url.search = '';
      return NextResponse.redirect(url);
    }
  }

  const protectedPaths = ['/dashboard', '/student', '/instructor', '/coaching'];
  const isProtectedPath =
    protectedPaths.some((path) => pathname.startsWith(path)) ||
    (isAdminPath && !adminSessionValid && !user);

  if (isProtectedPath && !user && !isPublicCredentialVerifyPath(pathname)) {
    if (isAdminPath) {
      return response;
    }
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    // Keep the query: `?lesson=…` is what makes an emailed or bookmarked link open the right lesson.
    const redirectPath = `${pathname}${request.nextUrl.search}`;
    if (redirectPath.startsWith('/') && !redirectPath.startsWith('//')) {
      url.searchParams.set('next', redirectPath);
    }
    return NextResponse.redirect(url);
  }

  // GP-760: no redirect AWAY from /login, /register, /forgot-password or /reset-password here. The
  // edge checks only the token signature; the server also checks that the session is still current
  // (verifyActiveSession: active, session generation, role). A cookie the server has ended (for
  // example by a password reset) is sent to /login by server layouts; bouncing it off /login on the
  // signature alone looped the browser between the two, and kept a signed-in user from using a
  // reset link. The auth pages render for everyone; signing in replaces the cookie.

  return response;
}
