import { describe, expect, it } from 'vitest';

// Next's own runtime matcher pieces, as in src/lib/routing/legacy-redirects.test.ts, so this
// checks what the server would match rather than a re-implementation.
import { getRedirectStatus, modifyRouteRegex } from 'next/dist/lib/redirect-status';
import { getPathMatch } from 'next/dist/shared/lib/router/utils/path-match';

import nextConfig from '../../next.config';

type Redirect = { source: string; destination: string; permanent?: boolean; statusCode?: number };

async function resolveRedirect(pathname: string) {
  const routes = ((await nextConfig.redirects?.()) ?? []) as Redirect[];
  for (const route of routes) {
    const match = getPathMatch(route.source, {
      strict: true,
      removeUnnamedParams: true,
      regexModifier: (regex) => modifyRouteRegex(regex, ['/_next']),
      sensitive: false,
    });
    if (match(pathname) !== false) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return { destination: route.destination, statusCode: getRedirectStatus(route as any) };
    }
  }
  return null;
}

/**
 * LB-D1 (UNI-4231): /membership was a 404. The membership page is /subscribe: it renders
 * MembershipLanding, e2e/membership-landing.spec.ts visits it, and /membership/enrol
 * describes itself as "the same checkout as the membership page".
 */
describe('/membership redirect', () => {
  it('/membership sends visitors to the membership page (/subscribe) with a temporary redirect', async () => {
    expect(await resolveRedirect('/membership')).toEqual({ destination: '/subscribe', statusCode: 307 });
  });

  it('/membership/enrol is a real page and is not redirected', async () => {
    expect(await resolveRedirect('/membership/enrol')).toBeNull();
  });
});
