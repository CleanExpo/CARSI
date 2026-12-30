#!/usr/bin/env node
/**
 * Licence guard for the live course DATA FIELDS — the half `check-live-catalogue.mjs` cannot see.
 *
 * That guard fetches each course PAGE and judges the rendered `<title>` and the slug. This one
 * fetches the course API record and judges the stored fields. The distinction is not academic:
 * measured 2026-09-06, the page guard reported 4 violations while the API held 35, because
 * `iicrc_discipline` is a column the page title never contains. A guard that reads one
 * projection of a record cannot make a claim about the record.
 *
 * WHAT IT CHECKS, and why each is licence-relevant (CLAUDE.md, founder ruling 2026-07-10):
 *
 *  1. `iicrc_discipline` must be null. CARSI courses are never branded with IICRC
 *     Registered-Training-School discipline acronyms. This field is not internal bookkeeping —
 *     it is rendered as an "IICRC <acronym>" badge to signed-in students at
 *     app/(dashboard)/dashboard/courses/[slug]/page.tsx:76.
 *  2. No "[discipline]-aligned" phrasing in title, description or short_description.
 *  3. No banned discipline acronym as a standalone word in those same fields.
 *  4. Every `cec_hours` claim must be backed by an approved entry in the CEC approvals
 *     registry with MATCHING hours. Absence of an approval yields no CEC, never a derived one.
 *
 * THREE TRAPS THIS IS BUILT AROUND, all of which have produced a false green in this repo:
 *
 *  - REACHING NOTHING IS NOT PASSING. Zero courses scanned exits 2, never 0. A network guard
 *    whose green means "I fetched nothing" is a defect this repo has already shipped once.
 *  - AN EMPTY REGISTRY IS NOT "NOTHING APPROVED". If the approvals file parses to zero entries
 *    the guard exits 2 rather than reporting every live CEC claim as unapproved. Measured
 *    2026-09-06: one local checkout held a 510-byte stub with 0 approvals while origin/main
 *    held 38. Reading the stub would have manufactured 27 false licence violations.
 *  - THE VERDICT LOGIC IS PURE AND SEPARATELY TESTABLE. `evaluateCourse` and `evaluateRun` take
 *    plain objects, so the self-test can plant a defect and watch the guard go red without
 *    needing production to be broken. A control only observed green has been tested for its
 *    ability to agree with you.
 *
 * Usage:
 *   node scripts/check-live-course-fields.mjs
 *   node scripts/check-live-course-fields.mjs --json
 *   CARSI_SITE=https://staging.example node scripts/check-live-course-fields.mjs
 *
 * Exit 0 = clean and non-vacuous. 1 = violations found. 2 = could not audit.
 *
 * EXPECTED RED until migration 20260907010000_strip_iicrc_discipline_branding reaches
 * production. Do not add a baseline to make it green — the whole point is that it is currently
 * telling the truth about 35 live courses.
 */
import { readFileSync } from 'node:fs';
import { cecHoursOn, slugKey } from '../src/lib/seed/cec-windows.mjs';
import { isEntryPoint } from './lib/is-entry-point.mjs';

import { IICRC_CODES, IICRC_ORDINARY_WORD_CODES } from './iicrc-codes.mjs';

const SITE = (process.env.CARSI_SITE || 'https://www.carsi.com.au').replace(/\/$/, '');

/** IICRC Registered-Training-School discipline designations. Mirrors check-live-catalogue.mjs. */
export const BANNED_ACRONYMS = IICRC_CODES; // the shared list: data/iicrc-codes.json

/** Fields whose prose is judged. */
export const TEXT_FIELDS = ['title', 'description', 'short_description'];

/**
 * Judge one course record. Pure — no network, no filesystem.
 *
 * @param {object} course  API record: { slug, title, description, short_description,
 *                         iicrc_discipline, cec_hours }
 * @param {Map<string, {status: string, hours: number|null}>} approvals  parseApprovals(), as at the
 *                         moment this record was read
 * @returns {string[]} violation strings; empty means clean
 */
export function evaluateCourse(course, approvals) {
  const v = [];
  if (!course || typeof course !== 'object') return ['record is not an object'];

  if (course.iicrc_discipline) {
    v.push(`iicrc_discipline is "${course.iicrc_discipline}" — must be null (CARSI courses carry no IICRC discipline designation)`);
  }

  for (const field of TEXT_FIELDS) {
    const value = course[field];
    if (typeof value !== 'string') continue;
    // CASE-INSENSITIVE ON PURPOSE. Both checks were case-sensitive until 2026-09-07, which
    // made this guard fail OPEN: an independent reviewer demonstrated that `wrt-aligned` and
    // a bare `wrt` both returned zero violations. Course titles and descriptions are authored
    // in the admin UI and are frequently lower-case or slug-derived, so the lower-case form is
    // the LIKELY shape of the defect, not an exotic one.
    if (/\b[a-z]{2,6}-aligned\b/i.test(value)) {
      v.push(`${field} contains "[discipline]-aligned" phrasing`);
    }
    for (const a of BANNED_ACRONYMS) {
      // Known collision, deliberately accepted: `OCT` matches "Oct" as a month abbreviation.
      // A licence guard must err toward flagging — a false positive costs one human read, a
      // false negative costs the CEC provider standing the business rests on. If this ever
      // fires on a real date, fix it by allow-listing that exact context (per CLAUDE.md),
      // never by dropping the flag or restoring case-sensitivity.
      // A code that is also an ordinary word (data/iicrc-codes.json "ordinaryWord") must be written
      // as the designation; OCT keeps its deliberate case-insensitive match described above.
      const flags = IICRC_ORDINARY_WORD_CODES.has(a) && a !== 'OCT' ? '' : 'i';
      if (new RegExp(`\\b${a}\\b`, flags).test(value)) {
        v.push(`${field} contains banned discipline acronym ${a}`);
        break;
      }
    }
  }

  const claimed = course.cec_hours;
  if (claimed !== null && claimed !== undefined) {
    // The site sends null for no credit, or the figure as text. Anything else is not a figure we can
    // judge, and "we could not read it" must not pass as "it claims nothing".
    const hours = typeof claimed === 'number' || /^\d+(\.\d+)?$/.test(claimed) ? Number(claimed) : Number.NaN;
    const a = approvals.get(slugKey(course.slug));
    if (!(hours >= 0)) {
      v.push(`cec_hours is ${JSON.stringify(claimed)}, which is not a number of hours`);
    } else if (hours > 0 && !a) {
      v.push(`claims cec_hours=${claimed} with NO entry in the CEC approvals registry`);
    } else if (hours > 0 && a.hours === null) {
      v.push(`claims cec_hours=${claimed} but no approval is in force today (registry status is "${a.status}")`);
    } else if (hours > 0 && a.hours !== hours) {
      v.push(`claims cec_hours=${claimed} but the approved figure is ${a.hours}`);
    }
  }

  return v;
}

/**
 * True when the answer is the course that was asked for, with the fields this guard judges. An error
 * page, another course's record or one with the credit field missing says nothing about `slug`.
 */
export function isRecordOf(record, slug) {
  return (
    typeof record === 'object' &&
    record !== null &&
    typeof record.slug === 'string' &&
    record.slug === slug &&
    typeof record.title === 'string' &&
    record.title.trim() !== '' &&
    'iicrc_discipline' in record &&
    'cec_hours' in record &&
    TEXT_FIELDS.every((f) => record[f] === undefined || record[f] === null || typeof record[f] === 'string')
  );
}

/**
 * Read every course and judge each one by the approvals in force when it was read, because one can
 * end at 00:00 UTC while the run is under way. A read that spans that midnight is made again: which
 * day's answer it holds cannot be told.
 *
 * @param {string[]} slugs
 * @param {(slug: string) => Promise<unknown>} read  the record, or a rejection when it cannot be read
 * @param {string} register  data/seed/cec-approvals.json, as text
 * @param {() => Date} [clock]
 */
export async function auditCourses(slugs, read, register, clock = () => new Date()) {
  const findings = [];
  let scanned = 0;
  let unreachable = 0;
  const day = (at) => at.toISOString().slice(0, 10);
  for (const slug of slugs) {
    let record = null;
    let at = null;
    for (let tries = 0; tries < 2 && !at; tries += 1) {
      const started = clock();
      try {
        record = await read(slug);
      } catch {
        break;
      }
      const ended = clock();
      if (day(started) === day(ended)) at = ended;
    }
    if (!at || !isRecordOf(record, slug)) {
      unreachable++;
      continue;
    }
    scanned++;
    const violations = evaluateCourse(record, parseApprovals(register, at));
    if (violations.length) findings.push({ slug, title: record.title, violations });
  }
  return { findings, scanned, unreachable };
}

/**
 * Decide the run's verdict from what was actually collected. Pure.
 *
 * Separated from evaluateCourse so the non-vacuity rules are testable on their own: they are
 * the rules most likely to be silently wrong, because their failure mode is a clean pass.
 *
 * @returns {{ code: 0|1|2, reason: string }}
 */
export function evaluateRun({ scanned, unreachable, total, approvalsCount, findings }) {
  if (approvalsCount === 0) {
    return { code: 2, reason: 'CEC approvals registry parsed to ZERO entries — refusing to judge CEC claims against an empty registry (this would report every live claim as unapproved)' };
  }
  if (scanned === 0) {
    return { code: 2, reason: `scanned 0 of ${total} courses — reaching nothing is not a pass` };
  }
  if (unreachable > 0) {
    return { code: 2, reason: `${unreachable} of ${total} courses were unreachable or did not answer with their own record — an incomplete scan cannot support a clean verdict` };
  }
  if (findings.length > 0) {
    return { code: 1, reason: `${findings.length} live course(s) carry IICRC branding or an unbacked CEC claim` };
  }
  return { code: 0, reason: `${scanned} live course(s) checked, all clean` };
}

/** The CEC approvals registry as slug -> {status, hours}, with the hours in force at `now` or null. */
export function parseApprovals(raw, now = new Date()) {
  const { approvals = [] } = JSON.parse(raw);
  return new Map(
    approvals.map((e) => [slugKey(e?.slug), { status: e?.status, hours: cecHoursOn(approvals, e?.slug, now) }])
  );
}

async function main() {
  const asJson = process.argv.includes('--json');

  let register;
  let approvals;
  try {
    register = readFileSync(new URL('../data/seed/cec-approvals.json', import.meta.url), 'utf8');
    approvals = parseApprovals(register);
  } catch (e) {
    console.error(`Could not read the CEC approvals registry: ${e.message}`);
    process.exit(2);
  }

  let slugs;
  try {
    const res = await fetch(`${SITE}/sitemap.xml`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`sitemap HTTP ${res.status}`);
    const xml = await res.text();
    slugs = [...xml.matchAll(/<loc>([^<]*\/courses\/[^<]+)<\/loc>/g)]
      .map((m) => m[1].split('/courses/')[1])
      .filter(Boolean);
    slugs = [...new Set(slugs)];
  } catch (e) {
    console.error(`Could not fetch the sitemap: ${e.message}`);
    process.exit(2);
  }

  const { findings, scanned, unreachable } = await auditCourses(
    slugs,
    async (slug) => {
      const res = await fetch(`${SITE}/api/lms/courses/${slug}`, { signal: AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    },
    register
  );

  const verdict = evaluateRun({
    scanned, unreachable, total: slugs.length, approvalsCount: approvals.size, findings,
  });

  if (asJson) {
    console.log(JSON.stringify({ site: SITE, scanned, unreachable, total: slugs.length, approvals: approvals.size, findings, verdict }, null, 2));
    process.exit(verdict.code);
  }

  console.log(`Live course field audit — ${SITE}`);
  console.log(`  sitemap course URLs: ${slugs.length}`);
  console.log(`  API records read:    ${scanned}`);
  console.log(`  unreachable:         ${unreachable}`);
  console.log(`  CEC approvals:       ${approvals.size}`);
  for (const f of findings) {
    console.log(`\n  ${f.slug}`);
    console.log(`    title: ${f.title}`);
    for (const v of f.violations) console.log(`    - ${v}`);
  }
  console.log(`\n${verdict.code === 0 ? 'OK' : 'FAIL'}: ${verdict.reason}`);
  process.exit(verdict.code);
}

if (isEntryPoint(import.meta.url)) {
  main();
}
