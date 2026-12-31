import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * A learner's CEC credit is decided once, by `resolveCourseCredit`. The first version of dated
 * credit had one rule and many callers, and each caller still chose its own date or its own check
 * of the register, so the certificate, the reminder and the IICRC email could disagree. This test
 * fails when a file outside the lists below works out a date or hours for itself. If it fails on
 * your file, call `resolveCourseCredit` (or `offeredCecHours` for an unfinished course).
 */

const ROOT = process.cwd();
const RESOLVER = 'src/lib/server/course-cec-hours.ts';
const REGISTER = 'src/lib/seed/cec-approvals.ts';

const RULES: { what: string; pattern: RegExp; allowed: string[] }[] = [
  {
    what: 'chooses between the first and the latest completion',
    pattern:
      /firstCompletedAt\s*(\?\?|\|\||\?(?![.:]))|completedAt\s*(\?\?|\|\|)\s*[\w.!?]*firstCompletedAt/,
    allowed: [RESOLVER],
  },
  {
    // Latest-only or first-only is as wrong as choosing between them, and each file that turns an
    // instant into a date can pick a different time zone. `completedDay` is the date to print.
    // This catches the direct form only. It cannot follow a date copied to a local variable first,
    // and is not meant to: `CertificateDay` (the type pages must be given) and the pages rendered in
    // `cec-credit-surfaces.test.tsx` are what prove the printed date. Do not extend the pattern.
    what: 'prints a completion instant',
    pattern:
      /ompleted(At|On)\b[)!?]*\s*\??\.\s*to\w*String\b|\b(format\w*|new Date|String|certificateDay)\([^()]*ompleted(At|On)\b/,
    allowed: [
      RESOLVER,
      'src/lib/admin/admin-dashboard-data.ts', // completions a day, and the latest-activity feed
      'src/lib/reviews/review-ask.ts', // how long since the learner finished
      'src/lib/audit/user-journey-runner.ts', // how long an automated check took
    ],
  },
  {
    what: 'makes a certificate date',
    pattern: /\bcertificateDay\(|\bas (unknown as )?CertificateDay\b/,
    allowed: [RESOLVER, 'src/lib/certificate/certificate-day.ts'],
  },
  {
    what: 'reads approval windows',
    pattern: /\b(cecCreditWindows|cecWindowCovering|priorPeriods)\b/,
    allowed: [
      RESOLVER,
      REGISTER,
      'src/components/tools/CECCalculator.tsx', // counts today's approvals; no learner involved
    ],
  },
  {
    // These answer "is the course approved", with no completion date.
    what: 'reads undated approved hours',
    pattern:
      /\b(resolveLmsCourseCecHours|formatLmsCourseCecHoursLabel|getApprovedCecHours|approvedCecHoursFromRegistry)\b/,
    allowed: [
      RESOLVER,
      REGISTER,
      'src/lib/seed/cec-hours.ts', // catalogue rows
      'src/lib/seed/cec-remediation.ts', // clears stale catalogue hours
      'src/lib/admin/admin-courses-service.ts', // the admin course list and editor
    ],
  },
  {
    what: 'asks which approval is in force today',
    pattern: /\b(getCurrentCecApproval|isCecApprovalCurrent)\b/,
    allowed: [
      REGISTER,
      'src/lib/server/cec-pack-offer.ts', // sells a pack of current courses
      'src/lib/admin/course-publish-gate.ts', // may this course's text name the IICRC
      'src/lib/seed/cec-remediation.ts', // catalogue hours still backed; no learner involved
      'app/(public)/courses/[slug]/enrol/page.tsx', // course sales page
    ],
  },
];

/**
 * Every file that asks for a learner's credit, and what proves its date and hours are the right
 * ones. A pattern can be worked around; a real page checked against the others cannot. Adding a
 * caller means adding it to `cec-credit-surfaces.test.tsx` and then to this list.
 */
const CALLERS = [
  'app/api/lms/credentials/me/route.ts',
  'src/lib/admin/admin-dashboard-data.ts', // a yes or no per enrolment, no date or hours shown
  'src/lib/admin/admin-user-progress.ts',
  'src/lib/server/certificate-cec-wording.ts',
  'src/lib/server/certificate-pdf.ts',
  'src/lib/server/course-cec-hours.ts',
  'src/lib/server/credential-public.ts',
  'src/lib/server/iicrc-cec-submission.ts',
  'src/lib/server/iicrc-renewal-communication.ts',
  'src/lib/server/learner-dashboard-data.ts',
  'src/lib/server/proof-pack.ts',
  'src/lib/server/renewal-summary.ts',
  'src/lib/server/team-records.ts',
];

/** Code only: a comment may name a function without calling it. */
const code = (text: string) =>
  text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

const breaks = (file: string, text: string) =>
  RULES.filter((r) => !r.allowed.includes(file) && r.pattern.test(code(text))).map((r) => r.what);

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return path === join('src', 'generated') ? [] : sources(path);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [path] : [];
  });
}

describe('only resolveCourseCredit decides which date and hours a learner is credited', () => {
  const files = [...sources('src'), ...sources('app')].map((f) =>
    relative(ROOT, join(ROOT, f)).split('\\').join('/')
  );

  it('no other file works it out', () => {
    expect(files.length).toBeGreaterThan(500);
    const found = files.flatMap((f) =>
      breaks(f, readFileSync(join(ROOT, f), 'utf8')).map((what) => `${f} ${what}`)
    );
    expect(found).toEqual([]);
  });

  it('every caller is one the surfaces test checks', () => {
    const callers = files.filter((f) =>
      /\bresolveCourseCredit\(/.test(code(readFileSync(join(ROOT, f), 'utf8')))
    );
    expect(callers.sort()).toEqual([...CALLERS].sort());
  });

  it('every allowed file still exists and still needs its entry', () => {
    for (const rule of RULES) {
      for (const file of rule.allowed) {
        expect(files, file).toContain(file);
        expect(code(readFileSync(join(ROOT, file), 'utf8')), `${file} ${rule.what}`).toMatch(
          rule.pattern
        );
      }
    }
  });

  it.each([
    [
      'const at = e.firstCompletedAt ?? e.completedAt;',
      'chooses between the first and the latest completion',
    ],
    [
      'const at = e.firstCompletedAt ? e.firstCompletedAt : e.completedAt;',
      'chooses between the first and the latest completion',
    ],
    [
      'const at = e.completedAt || e.firstCompletedAt;',
      'chooses between the first and the latest completion',
    ],
    [
      'completedAt: e.completedAt ? e.completedAt.toISOString() : null,',
      'prints a completion instant',
    ],
    ['date: e.completedAt!.toISOString().slice(0, 10),', 'prints a completion instant'],
    ['date: credit.completedOn?.toLocaleDateString("en-AU"),', 'prints a completion instant'],
    ['date: formatAuDate(credit.completedOn),', 'prints a completion instant'],
    ['date: new Date(row.firstCompletedAt!),', 'prints a completion instant'],
    ['date: certificateDay(at),', 'makes a certificate date'],
    ['date: text as CertificateDay,', 'makes a certificate date'],
    ['const w = entry.priorPeriods?.[0];', 'reads approval windows'],
    ['const hours = resolveLmsCourseCecHours({ slug }) ?? 0;', 'reads undated approved hours'],
    [
      'const hours = getCurrentCecApproval(slug)?.approvedHours;',
      'asks which approval is in force today',
    ],
  ])('catches %s', (line, what) => {
    expect(breaks('src/lib/server/new-surface.ts', line)).toEqual([what]);
  });

  it('allows a select, a type and a comment that name the fields', () => {
    const text = `
      // e.firstCompletedAt ?? e.completedAt
      const select = { firstCompletedAt: true, completedAt: true };
      type Dates = { firstCompletedAt?: Date | null };`;
    expect(breaks('src/lib/server/new-surface.ts', text)).toEqual([]);
  });
});
