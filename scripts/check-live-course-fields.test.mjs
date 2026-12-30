#!/usr/bin/env node
/**
 * Self-test for check-live-course-fields.mjs.
 *
 * Every case below plants a defect and asserts the guard REPORTS it. The first observed state
 * of a new control must be red, or it has only been tested for its ability to agree with you.
 *
 * Each non-vacuity case asserts its PRECONDITION before asserting the verdict: a control that
 * removes a token which was never present has planted nothing, and its pass means nothing.
 *
 * Run: node scripts/check-live-course-fields.test.mjs   (exit 0 = all passed)
 */
import { auditCourses, evaluateCourse, evaluateRun, isRecordOf, parseApprovals, BANNED_ACRONYMS, TEXT_FIELDS } from './check-live-course-fields.mjs';
import { IICRC_ORDINARY_WORD_CODES } from './iicrc-codes.mjs';

// Codes that are also ordinary words (data/iicrc-codes.json) must be written as the designation;
// OCT keeps its documented case-insensitive match.
const CASE_SENSITIVE = new Set([...IICRC_ORDINARY_WORD_CODES].filter((a) => a !== 'OCT'));

let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e.message}`);
  }
}
async function checkAsync(name, fn) {
  try {
    await fn();
    passed++;
  } catch (e) {
    failures.push(`${name}: ${e.message}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

const TERM = { approvedAt: '2024-01-18', expiresAt: '2027-01-18' };
/** `on-hold` keeps its credit until the hold's date; `renewed` has a gap between its two approvals. */
const REGISTER = JSON.stringify({
  approvals: [
    { slug: 'approved-one', status: 'approved', approvedHours: 1, ...TERM },
    { slug: 'approved-two', status: 'approved', approvedHours: 2, ...TERM },
    { slug: 'pending-one', status: 'submitted', approvedHours: 1, ...TERM },
    { slug: 'on-hold', status: 'not_submitted', approvedHours: null, priorPeriods: [{ approvedHours: 1, ...TERM, expiresAt: '2027-01-03' }] },
    { slug: 'renewed', status: 'approved', approvedHours: 2, approvedAt: '2027-02-08', expiresAt: '2030-02-08', priorPeriods: [{ approvedHours: 1, ...TERM }] },
  ],
});
const approvalsAt = (at) => parseApprovals(REGISTER, new Date(at));
const APPROVALS = approvalsAt('2026-12-29T00:00:00Z');

// ---------------------------------------------------------------- positive control
// Before trusting any "no violations" result, prove a clean record CAN return clean.
// Otherwise a guard that flags everything and a guard that works look identical.
check('positive control: a clean record yields no violations', () => {
  const clean = {
    slug: 'clean-course',
    title: 'Water Damage Restoration — Essentials',
    description: 'A concise introduction to water damage restoration fundamentals.',
    short_description: 'Essentials of water damage restoration.',
    iicrc_discipline: null,
    cec_hours: null,
  };
  const v = evaluateCourse(clean, APPROVALS);
  assert(v.length === 0, `expected clean, got: ${JSON.stringify(v)}`);
});

// ---------------------------------------------------------------- 1. discipline field
check('iicrc_discipline populated is a violation', () => {
  const base = { slug: 'x', title: 'Clean Title', iicrc_discipline: null, cec_hours: null };
  assert(evaluateCourse(base, APPROVALS).length === 0, 'PRECONDITION: base record must be clean, else this mutant proves nothing');

  const bad = { ...base, iicrc_discipline: 'WRT' };
  const v = evaluateCourse(bad, APPROVALS);
  assert(v.length === 1, `expected exactly 1 violation, got ${v.length}: ${JSON.stringify(v)}`);
  assert(/iicrc_discipline/.test(v[0]), `violation must name the field, got: ${v[0]}`);
  assert(/WRT/.test(v[0]), `violation must name the offending value, got: ${v[0]}`);
});

check('iicrc_discipline compound value ("WRT / ASD") is a violation', () => {
  // Measured in production 2026-09-06: two rows held "WRT / ASD", not a bare acronym.
  // A rule matching only single acronyms would pass over them.
  const v = evaluateCourse({ slug: 'x', title: 'T', iicrc_discipline: 'WRT / ASD', cec_hours: null }, APPROVALS);
  assert(v.some((s) => /iicrc_discipline/.test(s)), `compound discipline must be caught, got: ${JSON.stringify(v)}`);
});

check('empty-string discipline is NOT a violation', () => {
  // Guard against over-firing: '' is falsy and means "not set", same as null.
  const v = evaluateCourse({ slug: 'x', title: 'T', iicrc_discipline: '', cec_hours: null }, APPROVALS);
  assert(v.length === 0, `empty string must not fire, got: ${JSON.stringify(v)}`);
});

// ---------------------------------------------------------------- 2. "-aligned" phrasing
for (const field of TEXT_FIELDS) {
  check(`"-aligned" phrasing in ${field} is a violation`, () => {
    const base = { slug: 'x', title: 'T', description: 'd', short_description: 's', iicrc_discipline: null, cec_hours: null };
    assert(evaluateCourse(base, APPROVALS).length === 0, 'PRECONDITION: base must be clean');

    const bad = { ...base, [field]: 'Applied Structural Drying (ASD-aligned)' };
    const v = evaluateCourse(bad, APPROVALS);
    assert(v.some((s) => s.startsWith(field) && /aligned/.test(s)), `expected an "-aligned" finding on ${field}, got: ${JSON.stringify(v)}`);
  });
}

// ---------------------------------------------------------------- 3. bare acronyms
for (const acronym of BANNED_ACRONYMS) {
  check(`bare acronym ${acronym} in title is a violation`, () => {
    const v = evaluateCourse(
      { slug: 'x', title: `Introduction to ${acronym} Methods`, iicrc_discipline: null, cec_hours: null },
      APPROVALS,
    );
    assert(v.some((s) => s.includes(acronym)), `expected ${acronym} to be caught, got: ${JSON.stringify(v)}`);
  });
}

// ------------------------------------------------- 3b. LOWER-CASE bypass (regression, P1)
// An independent reviewer demonstrated on 2026-09-07 that this guard was fail-OPEN: both
// checks were case-sensitive, so `wrt-aligned` and a bare `wrt` returned ZERO violations.
// An ordinary-word code in lower or mixed case is the ordinary word ("Mrs", "rfi"), not the code;
// written as the designation it still fails.
for (const acronym of CASE_SENSITIVE) {
  const word = acronym[0] + acronym.slice(1).toLowerCase();
  check(`ordinary word ${word} in a title is not a violation`, () => {
    const v = evaluateCourse(
      { slug: 'x', title: `notes on ${word} for site teams`, iicrc_discipline: null, cec_hours: null },
      APPROVALS,
    );
    assert(!v.some((s) => s.includes(acronym)), `ordinary ${word} flagged: ${JSON.stringify(v)}`);
  });
  check(`designation ${acronym} written as the code is a violation`, () => {
    const v = evaluateCourse(
      { slug: 'x', title: `notes on ${acronym} for site teams`, iicrc_discipline: null, cec_hours: null },
      APPROVALS,
    );
    assert(v.some((s) => s.includes(acronym)), `${acronym} passed: ${JSON.stringify(v)}`);
  });
}

// Course text is authored in the admin UI and is often lower-case or slug-derived, so the
// lower-case form is the likely shape of the defect. These are the reviewer's exact cases.
for (const acronym of BANNED_ACRONYMS.filter((a) => !CASE_SENSITIVE.has(a))) {
  check(`LOWER-CASE bare acronym ${acronym.toLowerCase()} in title is a violation`, () => {
    const v = evaluateCourse(
      { slug: 'x', title: `introduction to ${acronym.toLowerCase()} methods`, iicrc_discipline: null, cec_hours: null },
      APPROVALS,
    );
    assert(v.some((s) => s.includes(acronym)), `lower-case ${acronym.toLowerCase()} bypassed the guard, got: ${JSON.stringify(v)}`);
  });
}

check('LOWER-CASE "-aligned" phrasing is a violation', () => {
  const v = evaluateCourse(
    { slug: 'x', title: 'applied structural drying (wrt-aligned)', iicrc_discipline: null, cec_hours: null },
    APPROVALS,
  );
  assert(v.some((s) => /aligned/.test(s)), `lower-case "-aligned" bypassed the guard, got: ${JSON.stringify(v)}`);
});

check('MIXED-CASE "-aligned" phrasing is a violation', () => {
  const v = evaluateCourse(
    { slug: 'x', title: 'Applied Structural Drying (Wrt-Aligned)', iicrc_discipline: null, cec_hours: null },
    APPROVALS,
  );
  assert(v.some((s) => /aligned/.test(s)), `mixed-case "-aligned" bypassed the guard, got: ${JSON.stringify(v)}`);
});

check('acronym embedded in a longer word does NOT fire', () => {
  // \b anchoring: "ASDIC" and "octopus" must not be read as ASD and OCT.
  const v = evaluateCourse(
    { slug: 'x', title: 'Understanding ASDIC and octopus habitats', iicrc_discipline: null, cec_hours: null },
    APPROVALS,
  );
  assert(v.length === 0, `substring match fired incorrectly: ${JSON.stringify(v)}`);
});

// ---------------------------------------------------------------- 4. CEC claims
check('CEC claim with no registry entry is a violation', () => {
  const v = evaluateCourse({ slug: 'not-in-registry', title: 'T', iicrc_discipline: null, cec_hours: 1 }, APPROVALS);
  assert(v.some((s) => /NO entry/.test(s)), `expected an unapproved-CEC finding, got: ${JSON.stringify(v)}`);
});

check('CEC claim against a non-approved status is a violation', () => {
  const v = evaluateCourse({ slug: 'pending-one', title: 'T', iicrc_discipline: null, cec_hours: 1 }, APPROVALS);
  assert(v.some((s) => /no approval is in force today \(registry status is "submitted"\)/.test(s)), `expected a status finding, got: ${JSON.stringify(v)}`);
});

check('CEC hours disagreeing with the approved figure is a violation', () => {
  const v = evaluateCourse({ slug: 'approved-two', title: 'T', iicrc_discipline: null, cec_hours: 7 }, APPROVALS);
  assert(v.some((s) => /approved figure is 2/.test(s)), `expected an hours-mismatch finding, got: ${JSON.stringify(v)}`);
});

check('CEC claim matching an approved entry is clean', () => {
  const v = evaluateCourse({ slug: 'approved-one', title: 'T', iicrc_discipline: null, cec_hours: 1 }, APPROVALS);
  assert(v.length === 0, `approved claim must pass, got: ${JSON.stringify(v)}`);
});

check('a claim is judged by the approval in force at that moment, to the millisecond', () => {
  const IN_FORCE = [];
  const LAPSED = [/no approval is in force today/];
  for (const [slug, hours, at, expected] of [
    ['approved-one', 1, '2024-01-17T23:59:59.999Z', LAPSED],
    ['approved-one', 1, '2024-01-18T00:00:00.000Z', IN_FORCE],
    ['approved-one', 1, '2027-01-17T23:59:59.999Z', IN_FORCE],
    ['approved-one', 1, '2027-01-18T00:00:00.000Z', LAPSED],
    ['on-hold', 1, '2027-01-02T23:59:59.999Z', IN_FORCE],
    ['on-hold', 1, '2027-01-03T00:00:00.000Z', LAPSED],
    ['renewed', 1, '2027-01-17T23:59:59.999Z', IN_FORCE],
    ['renewed', 2, '2027-01-17T23:59:59.999Z', [/approved figure is 1/]],
    ['renewed', 2, '2027-01-18T00:00:00.000Z', LAPSED],
    ['renewed', 2, '2027-02-07T23:59:59.999Z', LAPSED],
    ['renewed', 2, '2027-02-08T00:00:00.000Z', IN_FORCE],
  ]) {
    const v = evaluateCourse({ slug, title: 'T', iicrc_discipline: null, cec_hours: hours }, approvalsAt(at));
    assert(v.length === expected.length && expected.every((e, i) => e.test(v[i])), `${slug} at ${at}: got ${JSON.stringify(v)}`);
  }
});

check('cec_hours of 0 or null is not a claim', () => {
  for (const h of [0, null, undefined]) {
    const v = evaluateCourse({ slug: 'not-in-registry', title: 'T', iicrc_discipline: null, cec_hours: h }, APPROVALS);
    assert(v.length === 0, `cec_hours=${h} must not be treated as a claim, got: ${JSON.stringify(v)}`);
  }
});

// ---------------------------------------------------------------- non-vacuity rules
// These are the rules most likely to be silently wrong, because their failure mode is a
// comfortable pass rather than a crash.
check('an empty approvals registry exits 2, not 1', () => {
  const r = evaluateRun({ scanned: 80, unreachable: 0, total: 80, approvalsCount: 0, findings: [{ slug: 'a' }] });
  assert(r.code === 2, `expected 2 (cannot judge), got ${r.code}: ${r.reason}`);
  assert(/ZERO entries/.test(r.reason), `reason must name the empty registry, got: ${r.reason}`);
});

check('scanning zero courses exits 2, not 0', () => {
  const r = evaluateRun({ scanned: 0, unreachable: 0, total: 80, approvalsCount: 38, findings: [] });
  assert(r.code === 2, `reaching nothing must not pass, got ${r.code}: ${r.reason}`);
});

check('an incomplete scan exits 2 even with no findings', () => {
  const r = evaluateRun({ scanned: 79, unreachable: 1, total: 80, approvalsCount: 38, findings: [] });
  assert(r.code === 2, `a partial scan must not report clean, got ${r.code}: ${r.reason}`);
});

check('a complete clean scan exits 0', () => {
  const r = evaluateRun({ scanned: 80, unreachable: 0, total: 80, approvalsCount: 38, findings: [] });
  assert(r.code === 0, `expected 0, got ${r.code}: ${r.reason}`);
});

check('a complete scan with findings exits 1', () => {
  const r = evaluateRun({ scanned: 80, unreachable: 0, total: 80, approvalsCount: 38, findings: [{ slug: 'a' }, { slug: 'b' }] });
  assert(r.code === 1, `expected 1, got ${r.code}: ${r.reason}`);
  assert(/2 live course/.test(r.reason), `reason must count the findings, got: ${r.reason}`);
});

// ---------------------------------------------------------------- registry parsing
check('parseApprovals reads the documented shape and is non-empty', () => {
  const m = parseApprovals(JSON.stringify({ version: 1, approvals: [{ slug: 's', status: 'approved', approvedHours: 3, ...TERM }] }), new Date('2026-12-29T00:00:00Z'));
  assert(m.size === 1, `expected 1 entry, got ${m.size}`);
  assert(m.get('s').hours === 3, 'approvedHours must be read');
});

check('parseApprovals on a stub with an empty array yields size 0, which evaluateRun refuses', () => {
  // The real failure, measured 2026-09-06: a local checkout held a 510-byte stub with
  // "approvals": []. Parsing succeeds; the danger is treating the result as authoritative.
  const m = parseApprovals(JSON.stringify({ version: 1, approvals: [] }));
  assert(m.size === 0, 'stub must parse to zero');
  const r = evaluateRun({ scanned: 80, unreachable: 0, total: 80, approvalsCount: m.size, findings: [] });
  assert(r.code === 2, 'a zero-entry registry must force exit 2');
});

check('a figure that cannot be read is a violation, never "no claim"', () => {
  for (const h of [-1, '2 AUD', '', ' ', 'one', true, [], {}, Number.NaN]) {
    const v = evaluateCourse({ slug: 'approved-one', title: 'T', iicrc_discipline: null, cec_hours: h }, APPROVALS);
    assert(v.length === 1 && /not a number of hours/.test(v[0]), `${JSON.stringify(h)}: got ${JSON.stringify(v)}`);
  }
  for (const h of ['0', '1', '1.0']) {
    const v = evaluateCourse({ slug: 'approved-one', title: 'T', iicrc_discipline: null, cec_hours: h }, APPROVALS);
    assert(v.length === 0, `${JSON.stringify(h)}: got ${JSON.stringify(v)}`);
  }
});

// ---------------------------------------------------------------- the whole scan
const RECORD = (slug, over) => ({ slug, title: 'T', description: null, short_description: 's', iicrc_discipline: null, cec_hours: null, ...over });
const NOON = () => new Date('2026-12-29T12:00:00Z');

await checkAsync('each course must answer with its own complete record', async () => {
  const good = await auditCourses(['approved-one', 'b'], async (s) => RECORD(s), REGISTER, NOON);
  assert(good.scanned === 2 && good.unreachable === 0 && good.findings.length === 0, JSON.stringify(good));
  // One clean course answering for every address used to read as a clean site.
  const same = await auditCourses(['approved-one', 'b', 'c'], async () => RECORD('approved-one'), REGISTER, NOON);
  assert(same.scanned === 1 && same.unreachable === 2, JSON.stringify(same));
  const { cec_hours: _c, ...noCredit } = RECORD('b');
  for (const bad of [null, [], 'text', {}, { error: 'x' }, noCredit, RECORD('b', { title: '' }), RECORD('b', { description: 7 }), RECORD(' b ')]) {
    assert(!isRecordOf(bad, 'b'), `accepted ${JSON.stringify(bad)}`);
    const r = await auditCourses(['b'], async () => bad, REGISTER, NOON);
    assert(r.scanned === 0 && r.unreachable === 1, JSON.stringify(r));
  }
});

/** A clock that gives these times in turn, then stays at the last. */
const clockOf = (...times) => {
  const left = [...times];
  return () => new Date(left.length > 1 ? left.shift() : left[0]);
};
const claims = async (slug) => RECORD(slug, { cec_hours: '1' });

await checkAsync('each course is judged by the approvals in force when it was read', async () => {
  const before = '2027-01-17T23:59:58Z';
  const after = '2027-01-18T00:00:01Z';
  // The first course is read before the approval ends and the second after it.
  const r = await auditCourses(['approved-one', 'renewed'], claims, REGISTER, clockOf(before, before, after, after));
  assert(r.scanned === 2 && r.findings.length === 1 && r.findings[0].slug === 'renewed', JSON.stringify(r));
});

await checkAsync('a read that spans midnight is made again, and is unread if it happens twice', async () => {
  const before = '2027-01-17T23:59:58Z';
  const after = '2027-01-18T00:00:01Z';
  let reads = 0;
  const read = async (slug) => RECORD(slug, { cec_hours: (reads += 1) === 1 ? '1' : null });
  const again = await auditCourses(['approved-one'], read, REGISTER, clockOf(before, after, after, after));
  assert(reads === 2 && again.scanned === 1 && again.findings.length === 0, JSON.stringify({ reads, again }));
  const never = await auditCourses(['approved-one'], claims, REGISTER, clockOf(before, after, before, after));
  assert(never.scanned === 0 && never.unreachable === 1, JSON.stringify(never));
});

// ---------------------------------------------------------------- report
if (failures.length) {
  console.error(`FAIL — ${failures.length} of ${passed + failures.length} checks failed:`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`OK — ${passed} checks passed.`);
