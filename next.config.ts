import { withReticle } from '@reticlehq/next';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { NextConfig } from 'next';
import { HTML_LIMITED_BOT_UA_RE_STRING } from 'next/dist/shared/lib/router/utils/is-bot';

import { buildApiCorsHeaders } from './src/lib/security/api-cors';

const require = createRequire(import.meta.url);

// Pin the workspace root to this project. Without this, Next infers the root
// from the nearest lockfile and can wrongly select a parent directory (e.g. a
// stray ~/package-lock.json), which breaks module resolution such as
// `tailwindcss` during `next dev`.
const projectRoot = path.dirname(fileURLToPath(import.meta.url));

function reactPackageDir(pkg: 'react' | 'react-dom'): string {
  return path.dirname(require.resolve(`${pkg}/package.json`));
}

function webpackReactAliases(config: {
  resolve?: { alias?: Record<string, string | string[] | boolean> };
}) {
  const reactDir = reactPackageDir('react');
  const reactDomDir = reactPackageDir('react-dom');
  config.resolve = config.resolve ?? {};
  config.resolve.alias = {
    ...config.resolve.alias,
    react: reactDir,
    'react-dom': reactDomDir,
    'react/jsx-runtime': require.resolve('react/jsx-runtime'),
    'react/jsx-dev-runtime': require.resolve('react/jsx-dev-runtime'),
  };
  return config;
}

// NOTE: this project does NOT use a build-time PWA plugin. The service worker is
// hand-written at `public/sw.js` (carsi-v3, with push-notification handling) and
// registered by `src/components/lms/ServiceWorkerRegistration.tsx`. `next-pwa`
// was removed (#121): it generated nothing under the Turbopack build and only
// pulled a vulnerable workbox/serialize-javascript dependency chain. To add
// build-time precaching later, adopt a Turbopack-compatible approach (e.g.
// @serwist/next) rather than reinstating next-pwa.

const nextConfig: NextConfig = {
  // `output: 'standalone'` is required for the Docker / App Platform deploys —
  // Dockerfile, deploy/Dockerfile and scripts/prepare-standalone.sh consume
  // .next/standalone. But Next 16.3.0's Vercel builder regresses on standalone
  // output: its onBuildComplete step fails with `ENOENT next-server.js.nft.json`
  // even though `next build` DOES emit that file (verified locally). main on
  // 16.2.9 + standalone deployed green on Vercel; only the 16.3.0 upgrade broke
  // it. Vercel optimises output natively and does not need standalone, so drop
  // it on Vercel (process.env.VERCEL) and keep it for every other target. #659.
  output: process.env.VERCEL ? undefined : 'standalone',
  // The workshop instructor manual is read from docs/ at request time (staff-only route);
  // ship that one file with the route in standalone output.
  outputFileTracingIncludes: {
    '/api/lms/workshops/carpet-cleaning/instructor-manual': [
      './docs/course-content/ccw-workshop/instructor-guide.md',
    ],
    // GP-776: the publish gate reads each course's evidence ledger and its git course copy
    // (data/courses, data/seed) at request time. public/ is copied into the image separately.
    // A file missing at runtime blocks publishing; it never passes.
    '/api/admin/courses/[id]/workflow': ['./data/courses/**/*', './data/seed/**/*'],
  },
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  // Next 16 streams page metadata (title, description, canonical) into <body>, except for its
  // HTML-limited bot list, which gets it blocking in <head>. That list leaves out ordinary
  // Googlebot, so add Googlebot only (review of 7a2d510c). Browsers keep streaming and never wait
  // on the dynamic metadata reads; an all-agents pattern would hold every browser back.
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE_STRING}|\\bGooglebot\\b`, 'i'),
  async redirects() {
    return [
      // Existing marketing links use /signup; keep the course return path and
      // attribution query intact while sending learners to the real form.
      { source: '/signup', destination: '/register', permanent: true },
      {
        source: '/for',
        destination: '/role-guides',
        permanent: true,
      },
      {
        source: '/for/:slug',
        destination: '/role-guides/:slug',
        permanent: true,
      },
      // Personal onboarding is a dashboard modal, not the enterprise-only
      // /dashboard/onboarding hub. Give public visitors a useful starting point.
      { source: '/onboarding', destination: '/pathways', permanent: false },
      { source: '/student', destination: '/dashboard/student', permanent: true },
      { source: '/student/:path*', destination: '/dashboard/student/:path*', permanent: true },
      // Legacy workshop-materials URL. A page-level permanentRedirect() is served as
      // 200 + meta refresh once the response streams, so do it here as a real 308.
      {
        source: '/ccw-materials',
        destination: '/workshops/carpet-cleaning#materials',
        permanent: true,
      },
      // The CARSI workshop moved to its permanent CARSI URL (the old path carried the
      // roadshow partner's name). Keep old links and printed QR codes working.
      { source: '/ccw-training/workshop', destination: '/workshops/carpet-cleaning', permanent: true },
      // IICRC's public online-CEC listing links to /restoration-courses (404 until
      // 17/09/2026). `:path*` also matches the bare path and any sub-path.
      { source: '/restoration-courses/:path*', destination: '/courses', permanent: true },
      // CCW Business Growth Days convenience redirects → the combined event page.
      // (/ccw-melbourne and /ccw-sydney are real dedicated pages, not redirects.)
      { source: '/ccw-roadshow', destination: '/events/ccw-roadshow', permanent: false },
      { source: '/roadshow', destination: '/events/ccw-roadshow', permanent: false },
      // /membership was a 404 (UNI-4231, LB-D1). The membership page is /subscribe: it renders
      // MembershipLanding and /membership/enrol calls it "the membership page". Temporary, so
      // a real /membership page can replace it later without a cached permanent redirect.
      { source: '/membership', destination: '/subscribe', permanent: false },
      {
        source: '/programs/business-coaching',
        destination: '/ccw-training',
        permanent: true,
      },
      {
        source: '/programs/business-coaching/success',
        destination: '/ccw-training/success',
        permanent: false,
      },
      {
        source: '/coaching',
        destination: '/dashboard/coaching',
        permanent: true,
      },
      {
        source: '/coaching/:path*',
        destination: '/dashboard/coaching/:path*',
        permanent: true,
      },
    ];
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  transpilePackages: ['@shared'],
  webpack: (config) => webpackReactAliases(config),
  turbopack: { root: projectRoot },
  // `next dev` (16.3+) writes managed blocks into the tracked ./AGENTS.md, dirtying the
  // worktree and blocking the release receipt. Both writers are on by default; keep them off.
  // scripts/check-next-agent-rules.test.mjs holds this in place.
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: {
    unoptimized: true,
  },
  async headers() {
    // NOTE: Content-Security-Policy is set per-request (with a nonce) in
    // middleware (src/lib/api/middleware.ts + src/lib/security/csp.ts) so it can
    // use 'nonce-<n>' 'strict-dynamic' instead of 'unsafe-inline'. The remaining
    // static security headers stay here.
    return [
      {
        source: '/privacy',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-store, no-cache, must-revalidate, proxy-revalidate',
          },
        ],
      },
      {
        // Static Open Graph / share images are effectively immutable content.
        // Give them a long cache so social crawlers and the CDN don't refetch
        // them on every share. (Scoped to image assets only — NOT '/:path*',
        // which would risk caching authenticated HTML.)
        source: '/og-image.png',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        // Post-checkout utility page. Its section layout (app/(public)/subscribe/layout.tsx,
        // owned elsewhere) hands it the /subscribe canonical and "index, follow"; the header
        // keeps it out of search without touching that layout (route-canonical.test.ts).
        source: '/subscribe/success',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
      {
        source: '/images/og/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, stale-while-revalidate=604800',
          },
        ],
      },
      {
        // WS5: fail closed — emit the credentialed CORS grant only when
        // NEXT_PUBLIC_FRONTEND_URL is set (never the localhost fallback).
        source: '/api/:path*',
        headers: buildApiCorsHeaders(process.env.NEXT_PUBLIC_FRONTEND_URL),
      },
      {
        // Discovery files are fetched by agents on other origins.
        source: '/.well-known/:path*',
        headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }],
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            // Deprecated header; the legacy XSS auditor it enables has its own
            // bugs. Modern guidance is to disable it and rely on CSP.
            key: 'X-XSS-Protection',
            value: '0',
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
        ],
      },
    ];
  },
};

// Reticle (dev-time browser verification) only wraps the config for next dev.
// Any other NODE_ENV, including unset or test, gets the plain config.
export default process.env.NODE_ENV === 'development' ? withReticle(nextConfig) : nextConfig;
