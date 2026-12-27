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
      'app/(public)/courses/[slug]/enrol/page.tsx', // course sales page
    ],
  },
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
    ['const at = e.firstCompletedAt ?? e.completedAt;', RULES[0].what],
    ['const at = e.firstCompletedAt ? e.firstCompletedAt : e.completedAt;', RULES[0].what],
    ['const at = e.completedAt || e.firstCompletedAt;', RULES[0].what],
    ['const w = entry.priorPeriods?.[0];', RULES[1].what],
    ['const hours = resolveLmsCourseCecHours({ slug }) ?? 0;', RULES[2].what],
    ['const hours = getCurrentCecApproval(slug)?.approvedHours;', RULES[3].what],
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
