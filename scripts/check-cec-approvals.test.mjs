#!/usr/bin/env node
/**
 * Non-vacuity proof for the CEC approvals registry validator (GP-498), focused on the
 * catalogue ↔ registry consistency that closes the resolveCatalogCecHours concern: a positive
 * (or coercible-to-positive) catalogue cecHours without an approved registry entry MUST fail.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decidedCourses,
  findChangedCecHistory,
  findExpiringCecApprovals,
  findUnprovenApprovals,
  formatExpiryWarning,
  readLiveRegistry,
  validateCecApprovals,
} from './check-cec-approvals.mjs';

const approvedRegistry = {
  version: 1,
  approvals: [
    {
      slug: 'water-damage-restoration',
      status: 'approved',
      approvedHours: 2,
      approvedAt: '2026-01-01',
      expiresAt: '2029-01-01',
      iicrcReference: 'REF-1',
      evidence: 'email',
    },
  ],
};
const emptyRegistry = { version: 1, approvals: [] };

function courses(cecHours) {
  return { courses: [{ slug: 'water-damage-restoration', title: 'X', durationHours: 4, cecHours }] };
}

// A renewed approval, with its earlier window kept so past learners' credit does not move.
const PRIOR = {
  approvedHours: 2,
  approvedAt: '2023-01-01',
  expiresAt: '2026-01-01',
  iicrcReference: 'REF-0',
  evidence: 'letter',
};
const renewed = (priorPeriods, current = {}) => ({
  version: 1,
  approvals: [
    { ...approvedRegistry.approvals[0], expiresAt: '2029-01-01', ...current, priorPeriods },
  ],
});

const WINDOW = (name) => new RegExp(`${name} must record "approvedAt" before "expiresAt"`);
const OVERLAP = (name) => new RegExp(`${name} starts before the approval listed ahead of it ends`);

// Each refused case names the problems it must be refused for, one pattern each and nothing else.
// "It failed" is not enough: a case refused for a second reason hides the loss of the first.
const cases = [
  // [name, registry, catalog, expected problems]
  ['numeric positive WITHOUT approval fails', emptyRegistry, courses(5), [/advertises cecHours 5 but has no approved/]],
  ['coercible string "5" WITHOUT approval fails (the P1 gap)', emptyRegistry, courses('5'), [/non-numeric cecHours "5"/]],
  ['string "0" is still non-numeric → fails closed', emptyRegistry, courses('0'), [/non-numeric cecHours "0"/]],
  ['boolean cecHours fails closed', emptyRegistry, courses(true), [/non-numeric cecHours true/]],
  ['numeric positive WITH approval passes', approvedRegistry, courses(2), []],
  ['zero cecHours passes (explicit not-approved)', emptyRegistry, courses(0), []],
  ['null cecHours passes', emptyRegistry, courses(null), []],
  ['negative cecHours fails', approvedRegistry, courses(-1), [/not a whole number of 0 or more/]],
  ['part cecHours fails, approved or not', approvedRegistry, courses(1.5), [/not a whole number of 0 or more/]],
  ['a renewal that keeps its earlier window passes', renewed([PRIOR]), courses(2), []],
  ['earlier windows that are not a list fail', renewed(PRIOR), courses(2), [/"priorPeriods" must be an array/]],
  ['an earlier window with no start date fails', renewed([{ ...PRIOR, approvedAt: null }]), courses(2), [WINDOW('priorPeriods\\[0\\]')]],
  ['an earlier window with no end date fails', renewed([{ ...PRIOR, expiresAt: null }]), courses(2), [WINDOW('priorPeriods\\[0\\]')]],
  ['an earlier window that ends before it starts fails', renewed([{ ...PRIOR, expiresAt: '2022-01-01' }]), courses(2), [WINDOW('priorPeriods\\[0\\]')]],
  ['an earlier window that ends the day it starts fails', renewed([{ ...PRIOR, expiresAt: PRIOR.approvedAt }]), courses(2), [WINDOW('priorPeriods\\[0\\]')]],
  ['an earlier window overlapping the current one fails', renewed([{ ...PRIOR, expiresAt: '2026-02-01' }]), courses(2), [OVERLAP('the current approval')]],
  ['an earlier window overlapping a renewal that is still pending passes', { version: 1, approvals: [{ slug: 'water-damage-restoration', status: 'submitted', approvedAt: '2025-01-01', priorPeriods: [PRIOR] }] }, courses(0), []],
  ['an earlier window dated with a time but no zone fails', renewed([{ ...PRIOR, expiresAt: '2025-12-31T00:00:00' }]), courses(2), [WINDOW('priorPeriods\\[0\\]')]],
  ['an earlier window ending on a day that does not exist fails', renewed([{ ...PRIOR, expiresAt: '2025-02-30' }]), courses(2), [WINDOW('priorPeriods\\[0\\]')]],
  ['a current approval ending on a day that does not exist fails', renewed(undefined, { expiresAt: '2029-02-30' }), courses(2), [WINDOW('the current approval')]],
  ['a current approval ending in a year with no day fails', renewed(undefined, { expiresAt: '2029' }), courses(2), [WINDOW('the current approval')]],
  ['a current approval starting at a time with no zone fails', renewed(undefined, { approvedAt: '2026-01-01T09:00:00' }), courses(2), [WINDOW('the current approval')]],
  ['a renewal with no end date fails', renewed([PRIOR], { expiresAt: null }), courses(2), [WINDOW('the current approval')]],
  ['earlier windows out of order fail', renewed([PRIOR, { ...PRIOR, approvedAt: '2020-01-01', expiresAt: '2023-01-01' }]), courses(2), [OVERLAP('priorPeriods\\[1\\]')]],
  ['an earlier window with part hours fails', renewed([{ ...PRIOR, approvedHours: 1.5 }]), courses(2), [/priorPeriods\[0\] must record "approvedHours" as a whole number/]],
  ['an earlier window with no hours fails', renewed([{ ...PRIOR, approvedHours: 0 }]), courses(2), [/priorPeriods\[0\] must record "approvedHours" as a whole number/]],
  ['an earlier window with no reference fails', renewed([{ ...PRIOR, iicrcReference: ' ' }]), courses(2), [/priorPeriods\[0\] must record "iicrcReference"/]],
  ['an earlier window with no evidence fails', renewed([{ ...PRIOR, evidence: undefined }]), courses(2), [/priorPeriods\[0\] must record "evidence"/]],
  ['an earlier window with a note passes', renewed([{ ...PRIOR, note: 'moved here on renewal' }]), courses(2), []],
  // A whole entry pasted in is refused even beside a valid earlier window of the same course.
  ['another course pasted in whole fails', renewed([PRIOR, { ...PRIOR, approvedAt: '2026-01-01', slug: 'other-course', status: 'approved', title: 'Other' }], { approvedAt: '2029-01-01', expiresAt: '2032-01-01' }), courses(2), [/priorPeriods\[1\] must hold only .*not slug, status, title/]],
  ['this course pasted in whole fails', renewed([{ ...PRIOR, status: 'approved' }]), courses(2), [/priorPeriods\[0\] must hold only .*not status/]],
  ['an hour figure too large to be exact fails', renewed([{ ...PRIOR, approvedHours: 2 ** 54 }]), courses(2), [/priorPeriods\[0\] must record "approvedHours" as a whole number/]],
  ['a catalogue figure above the approved one fails', approvedRegistry, courses(3), [/advertises cecHours 3 but the approval on the register is for 2/]],
  ['a course name with a space after it fails', { approvals: [{ ...approvedRegistry.approvals[0], slug: 'water-damage-restoration ' }] }, courses(2), [/must be in lower case, without spaces/]],
  ['a course longer than can be counted fails', approvedRegistry, { courses: [{ ...courses(2).courses[0], durationHours: 2 ** 54 }] }, [/durationHours/]],
  ['a course listed twice in the catalogue fails', approvedRegistry, { courses: [...courses(2).courses, { ...courses(2).courses[0], durationHours: 1 }] }, [/lists the course "water-damage-restoration" twice/]],
  ['an empty catalogue row is explained', approvedRegistry, { courses: [null, ...courses(2).courses] }, [/courses\[0\] needs a "slug"/]],
  ['a register row that is a list is explained', { approvals: [[]] }, courses(0), [/entry must be an object/]],
  ['a status that is an object is explained', { approvals: [{ slug: 'water-damage-restoration', status: { toString: null } }] }, courses(0), [/status {"toString":null} invalid/]],
  ['a first approval with no end date fails', renewed(undefined, { expiresAt: undefined }), courses(2), [WINDOW('the current approval')]],
  ['a first approval that ends before it starts fails', renewed(undefined, { expiresAt: '2025-01-01' }), courses(2), [WINDOW('the current approval')]],
];

let failed = 0;
const expect = (name, ok, detail) => {
  if (!ok) {
    console.error(`✖ ${name}${detail ? `: ${detail}` : ''}`);
    failed++;
  }
};
/** Exactly these problems, in this order: none missing and none extra. */
const only = (errors, patterns) =>
  errors.length === patterns.length && patterns.every((p, i) => p.test(errors[i]));
for (const [name, registry, catalog, problems] of cases) {
  const { errors } = validateCecApprovals(registry, catalog);
  expect(name, only(errors, problems), `got ${errors.length} problem(s)\n    ${errors.join('\n    ')}`);
}

// Expiry warning (non-blocking): an approval inside the 90-day window MUST be reported, one
// outside it must not, and neither may turn the validator red.
const NOW = new Date('2026-11-01T00:00:00Z');
const expiryRegistry = {
  version: 1,
  approvals: [
    { ...approvedRegistry.approvals[0], expiresAt: '2027-01-18' },
    { ...approvedRegistry.approvals[0], slug: 'far-off', expiresAt: '2028-05-15' },
    { ...approvedRegistry.approvals[0], slug: 'lapsed', expiresAt: '2026-10-01' },
    { slug: 'pending', status: 'submitted', expiresAt: '2026-11-01' },
  ],
};
const expiring = findExpiringCecApprovals(expiryRegistry, NOW, 90);
expect(
  'expiring + lapsed approvals are reported, soonest first; far-off and non-approved are not',
  JSON.stringify(expiring.map((e) => e.slug)) === JSON.stringify(['lapsed', 'water-damage-restoration']),
  JSON.stringify(expiring)
);
expect('days left is counted (2026-11-01 → 2027-01-18 = 78)', expiring[1]?.daysLeft === 78, JSON.stringify(expiring[1]));
expect(
  'warning is a GitHub annotation naming the slug',
  formatExpiryWarning(expiring[1]).startsWith('::warning') &&
    formatExpiryWarning(expiring[1]).includes('water-damage-restoration'),
);
expect(
  '96 days out is outside the 90-day window',
  findExpiringCecApprovals(expiryRegistry, new Date('2026-10-14T00:00:00Z'), 90).every(
    (e) => e.slug !== 'water-damage-restoration'
  )
);
expect('a lapsed approval says EXPIRED', formatExpiryWarning(expiring[0]).includes('EXPIRED'));
expect(
  'an expiring approval does not fail validation',
  validateCecApprovals({ version: 1, approvals: [expiryRegistry.approvals[0]] }, courses(2)).errors
    .length === 0
);

// Past approvals may never be changed or dropped: learners' credit is read from them.
{
  // Early afternoon in Brisbane: learners have already finished courses on this UTC day.
  const now = new Date('2026-12-27T03:58:00Z');
  const first = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18', iicrcReference: 'R1' };
  const second = { approvedHours: 1, approvedAt: '2027-02-08', expiresAt: '2030-02-08', iicrcReference: 'R2' };
  const third = { approvedHours: 2, approvedAt: '2030-03-01', expiresAt: '2033-03-01', iicrcReference: 'R3' };
  const reg = (current, priorPeriods, status = 'approved') => ({
    approvals: [{ slug: 'course-x', status, ...current, ...(priorPeriods ? { priorPeriods } : {}) }],
  });
  const pending = { approvedHours: null };
  const catalog = { courses: [{ slug: 'course-x', durationHours: 2 }] };
  const changes = (base, next) => [
    ...findChangedCecHistory(base, next, now),
    ...findUnprovenApprovals([base], next, catalog, now),
  ];
  const EARLIER = /is an earlier period that was never on the register as a current approval/;
  /** The window with this reference is reported as changed or gone. */
  const LOST = (reference) =>
    new RegExp(`the approval of .*reference "${reference}" is no longer on the register as recorded`);
  const history = [
    // [name, base, next, expected problems]
    ['an unchanged register', reg(first), reg(first), []],
    ['a renewal that keeps the old window', reg(first), reg(second, [first]), []],
    ['a pending renewal that keeps the old window', reg(first), reg(pending, [first], 'submitted'), []],
    ['a second renewal that keeps both', reg(second, [first]), reg(third, [first, second]), []],
    ['a credit put on hold from the day after tomorrow', reg(first), reg(pending, [{ ...first, expiresAt: '2026-12-29' }], 'not_submitted'), []],
    ['a credit put on hold from tomorrow, under a day away', reg(first), reg(pending, [{ ...first, expiresAt: '2026-12-28' }], 'not_submitted'), [LOST('R1')]],
    ['a credit put on hold from today', reg(first), reg(pending, [{ ...first, expiresAt: '2026-12-27' }], 'not_submitted'), [LOST('R1')]],
    ['a renewal typed over the old window', reg(first), reg(second), [LOST('R1')]],
    ['a kept window with its hours changed', reg(first), reg(second, [{ ...first, approvedHours: 2 }]), [LOST('R1'), EARLIER]],
    ['a kept window with its reference changed', reg(first), reg(second, [{ ...first, iicrcReference: 'R9' }]), [LOST('R1'), EARLIER]],
    ['a kept window with its start changed', reg(first), reg(second, [{ ...first, approvedAt: '2024-02-18' }]), [LOST('R1'), EARLIER]],
    ['a second renewal typed over the first', reg(second, [first]), reg(third, [first]), [LOST('R2')]],
    ['an archived window dropped, the current one kept', reg(second, [first]), reg(second, []), [LOST('R1')]],
    ['an archived window with only its hours changed', reg(second, [first]), reg(second, [{ ...first, approvedHours: 2 }]), [LOST('R1'), EARLIER]],
    ['an archived window dropped at the next renewal', reg(second, [first]), reg(third, [second]), [LOST('R1')]],
    ['the middle of three windows dropped', reg(third, [first, second]), reg(third, [first]), [LOST('R2')]],
    ['an approval older than the first one added in front', reg(first), reg(first, [{ ...first, approvedAt: '2020-01-01', expiresAt: '2021-01-01' }]), [EARLIER]],
    ['an approval older than an archived first one', reg(second, [first]), reg(second, [{ ...first, approvedAt: '2020-01-01', expiresAt: '2021-01-01' }, first]), [EARLIER]],
    ['an approval added in the gap between two', reg(second, [first]), reg(second, [first, { ...first, approvedAt: '2027-01-18', expiresAt: '2027-02-08', iicrcReference: 'R9' }]), [EARLIER]],
    ['an expiry stretched instead of renewed', reg(first), reg({ ...first, expiresAt: '2030-01-18' }), [LOST('R1')]],
    ['a window cut back to a date already passed', reg(first), reg(pending, [{ ...first, expiresAt: '2026-06-01' }], 'not_submitted'), [LOST('R1')]],
    ['a status change that drops the window', reg(first), reg(pending, null, 'not_submitted'), [LOST('R1')]],
    ['a status change that leaves the window filled in', reg(first), reg(first, null, 'submitted'), [LOST('R1')]],
    ['a course removed from the register', reg(first), { approvals: [] }, [LOST('R1')]],
    ['a first approval of a course that was waiting', reg(pending, null, 'submitted'), reg(second), []],
    ['a first approval of a course not submitted before', reg(pending, null, 'not_submitted'), reg(second), []],
    ['a first approval of a course not on the register', { approvals: [] }, reg(second), []],
  ];
  for (const [name, base, next, problems] of history) {
    const errors = changes(base, next);
    expect(
      `history: ${name} ${problems.length ? 'fails' : 'passes'}`,
      only(errors, problems),
      `got ${errors.length} problem(s) ${errors.join(' ')}`
    );
  }
  // Exactly 24 hours is enough notice; a millisecond less is not.
  const hold = reg(pending, [{ ...first, expiresAt: '2026-12-28' }], 'not_submitted');
  const notice = (at) => findChangedCecHistory(reg(first), hold, new Date(at));
  expect('history: a hold with exactly 24 hours to go passes', only(notice('2026-12-27T00:00:00.000Z'), []));
  expect('history: a hold a millisecond under 24 hours fails', only(notice('2026-12-27T00:00:00.001Z'), [LOST('R1')]));
}

// A new approval grants credit. Only the ordinary one passes without a decision: each refused case
// differs from an accepted one in the field it is named for.
{
  const now = new Date('2027-02-10T00:00:00Z');
  const first = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18', iicrcReference: 'R1' };
  const second = { approvedHours: 2, approvedAt: '2027-02-08', expiresAt: '2030-02-08', iicrcReference: 'R2', evidence: 'email' };
  const between = { ...second, approvedAt: '2027-01-18', expiresAt: '2027-02-08', iicrcReference: 'R9' };
  const reg = (current, priorPeriods = [], status = 'approved') => ({
    approvals: [{ slug: 'Course-X', status, ...current, priorPeriods }],
  });
  const waiting = reg({ approvedHours: null }, [], 'submitted');
  const course = (durationHours) => ({ courses: [{ slug: 'course-x', durationHours }] });
  const long = course(2);
  const EARLIER = /is an earlier period that was never on the register/;
  const OLD = /starts before 2026-08-27/;
  const UNTIMED = /the course has no numeric "durationHours"/;
  const rows = [
    // [name, registers compared with, next, catalogue, expected problems]
    ['a first approval', [waiting], reg(second), long, []],
    ['a renewal', [reg(first)], reg(second, [first]), long, []],
    ['a renewal recorded after its start', [reg(first)], reg({ ...second, approvedAt: '2027-01-18' }, [first]), long, []],
    ['a hold, whose window is an old one ending early', [reg(first)], reg({ approvedHours: null }, [{ ...first, expiresAt: '2027-01-03' }], 'not_submitted'), course(undefined), []],
    ['one only the live register holds', [waiting, reg(first)], reg(first), course(undefined), []],
    ['one only main holds, after a rollback', [reg(second, [first]), reg(first)], reg(second, [first]), course(undefined), []],
    ['an earlier period beside a first approval', [waiting], reg(second, [between]), long, [EARLIER]],
    ['an earlier period in a gap', [reg(first)], reg(second, [first, between]), long, [EARLIER]],
    ['an earlier period of a course still waiting', [waiting], reg({ approvedHours: null }, [between], 'submitted'), long, [EARLIER]],
    ['a current approval older than one on record', [reg({ approvedHours: null }, [second], 'not_submitted')], reg({ ...between, expiresAt: '2030-01-18' }), long, [/is older than one already on record/]],
    ['a first approval that starts before the original list', [waiting], reg({ ...second, approvedAt: '2026-08-26' }), long, [OLD]],
    ['a first approval that starts with the original list', [waiting], reg({ ...second, approvedAt: '2026-08-27' }), long, []],
    ['a first approval that ends today', [waiting], reg({ ...second, expiresAt: '2027-02-10' }), long, [/has already ended/]],
    ['a first approval that ends tomorrow', [waiting], reg({ ...second, expiresAt: '2027-02-11' }), long, []],
    ['one under the old reference', [reg(first)], reg({ ...second, iicrcReference: ' r1 ' }, [first]), long, [/uses the reference of another approval/]],
    ['one with more hours than the course', [waiting], reg({ ...second, approvedHours: 3 }), long, [/has more hours than the course is long \(2\)/]],
    ['one for a course with no length', [waiting], reg(second), course(undefined), [UNTIMED]],
    ['one for a course with its length as text', [waiting], reg(second), course('2'), [UNTIMED]],
  ];
  for (const [name, known, next, catalog, problems] of rows) {
    const errors = findUnprovenApprovals(known, next, catalog, now);
    expect(`new approval: ${name} ${problems.length ? 'fails' : 'passes'}`, only(errors, problems), errors.join(' ') || 'nothing refused');
  }

  // A decision excuses exactly the result it lists, for that course, for 14 days.
  const late = reg({ approvedHours: null }, [{ ...first, expiresAt: '2027-01-10' }], 'not_submitted');
  const decision = {
    slug: 'course-x', decidedBy: 'Phill McGurk', decidedOn: '2027-02-10', reason: 'The release failed.',
    approvals: [{ ...first, expiresAt: '2027-01-10' }],
  };
  const { decidedBy: _by, ...unsigned } = decision;
  const refused = (changes, at = now, next = late) => {
    const { decided } = decidedCourses(next, { decisions: [{ ...decision, ...changes }] }, at);
    return findChangedCecHistory(reg(first), next, at, decided).length === 1;
  };
  expect('decision: the change is refused without one', findChangedCecHistory(reg(first), late, now).length === 1);
  expect('decision: the exact result is allowed', !refused({}));
  expect('decision: one made today in Brisbane, tomorrow in UTC, is allowed', !refused({ decidedOn: '2027-02-11' }));
  expect('decision: on its last day it is allowed', !refused({ decidedOn: '2027-01-27' }));
  for (const [name, changes] of [
    ['another course', { slug: 'course-y' }],
    ['another end', { approvals: [{ ...first, expiresAt: '2027-01-11' }] }],
    ['other hours', { approvals: [{ ...first, approvedHours: 2, expiresAt: '2027-01-10' }] }],
    ['one approval too many', { approvals: [...decision.approvals, second] }],
    ['no approvals', { approvals: [] }],
    ['a date over 14 days ago', { decidedOn: '2027-01-26' }],
    ['a date still to come', { decidedOn: '2027-02-12' }],
    ['nobody named', { decidedBy: ' ' }],
  ]) {
    expect(`decision: one with ${name} excuses nothing`, refused(changes));
  }
  const newer = { ...decision, approvals: [{ ...first, expiresAt: '2027-01-12' }] };
  const both = (...decisions) => decidedCourses(late, { decisions }, now).decided.has('course-x');
  expect('decision: one replaced by a later one excuses nothing', !both(decision, newer) && both(newer, decision));
  expect('decision: a course can be taken off the register', !refused({ approvals: [] }, now, { approvals: [] }));
  const missing = reg(second, [first, between]);
  const { decided } = decidedCourses(missing, { decisions: [{ ...decision, approvals: [first, between, second] }] }, now);
  expect('decision: an earlier period can be allowed', findUnprovenApprovals([reg(first)], missing, long, now, decided).length === 0);
  for (const [name, file] of [['no file', null], ['no list', {}], ['an unsigned decision', { decisions: [unsigned] }], ['an empty row', { decisions: [null] }]]) {
    expect(`decision: ${name} is reported`, decidedCourses(late, file, now).errors.length === 1);
  }
}

// The release check reads the register from the commit the live site reports, not from the one
// being released. A throwaway repository holds two commits with different registers; live is older.
{
  const root = mkdtempSync(join(tmpdir(), 'cec-live-'));
  const path = 'data/seed/cec-approvals.json';
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
  const commit = (register) => {
    writeFileSync(join(root, path), JSON.stringify(register));
    git('add', '.');
    git(
      '-c', 'user.name=Self-test', '-c', 'user.email=self-test@example.invalid',
      '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--no-verify', '-m', 'register'
    );
    return git('rev-parse', 'HEAD');
  };
  try {
    git('init', '--quiet');
    mkdirSync(join(root, 'data', 'seed'), { recursive: true });
    const liveRegister = { version: 1, approvals: [{ slug: 'live-now' }] };
    const live = commit(liveRegister);
    const releasing = commit({ version: 1, approvals: [{ slug: 'being-released' }] });
    let asked = '';
    const read = (body) =>
      readLiveRegistry(root, path, async (url) => {
        asked = url;
        return new Response(body);
      });
    const got = await read(JSON.stringify({ build: { commit: live } }));
    expect('live: the two commits differ', live !== releasing);
    expect('live: the live site is asked', asked === 'https://carsi.com.au/api/health', asked);
    expect(
      'live: the register of the live commit is read, not the one being released',
      JSON.stringify(got) === JSON.stringify({ ref: live.slice(0, 8), registry: liveRegister }),
      JSON.stringify(got)
    );
    expect('live: a page that is not JSON gives nothing', (await read('<html>')) === null);
    // Both of these name a real commit here, so only the check on the commit's form refuses them.
    for (const name of ['HEAD', live.slice(0, 12)]) {
      const body = JSON.stringify({ build: { commit: name } });
      expect(`live: "${name}" is not a full commit, so it gives nothing`, (await read(body)) === null);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// The real command, end to end, in a throwaway repository: a pull request against main, with a decision
// and without one. Its date is the real one, so the approvals are dated from today.
{
  const dir = mkdtempSync(join(tmpdir(), 'cec-cli-'));
  const here = dirname(fileURLToPath(import.meta.url));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const write = (path, body) => writeFileSync(join(dir, path), JSON.stringify(body));
  const window = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: day(400), iicrcReference: 'R1', evidence: 'list' };
  const held = (end) => ({
    approvals: [{ slug: 'course-x', status: 'not_submitted', approvedHours: null, priorPeriods: [{ ...window, expiresAt: end }] }],
  });
  const run = (register, decisions) => {
    write('data/seed/cec-approvals.json', register);
    write('data/seed/cec-approval-decisions.json', { decisions });
    const { CI: _ci, GITHUB_BASE_REF: _base, GITHUB_EVENT_NAME: _event, GITHUB_REF: _ref, ...env } = process.env;
    const done = spawnSync(process.execPath, [join(dir, 'scripts/check-cec-approvals.mjs')], { encoding: 'utf8', env });
    return { code: done.status, out: done.stdout + done.stderr };
  };
  try {
    for (const path of ['scripts/check-cec-approvals.mjs', 'scripts/lib/is-entry-point.mjs', 'src/lib/seed/cec-windows.mjs']) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      cpSync(join(here, '..', path), join(dir, path));
    }
    mkdirSync(join(dir, 'data/seed'), { recursive: true });
    write('data/seed/courses-catalog.json', { courses: [{ slug: 'course-x', durationHours: 1, cecHours: 0 }] });
    write('data/seed/cec-approvals.json', { approvals: [{ slug: 'course-x', status: 'approved', ...window }] });
    git('init', '--quiet', '--initial-branch=work');
    git('add', '-A');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--no-verify', '-m', 'main');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD');
    git('-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--no-verify', '--allow-empty', '-m', 'work');
    const decision = {
      slug: 'course-x', decidedBy: 'Phill McGurk', decidedOn: day(0), reason: 'test',
      approvals: [{ ...window, expiresAt: day(-1) }],
    };
    const cases = [
      ['a hold a few days ahead', held(day(4)), [], 0, /changed in a way that is allowed/],
      ['a hold whose date has passed', held(day(-1)), [], 1, /no longer on the register as recorded/],
      ['the same, decided', held(day(-1)), [decision], 0, /::warning.*"course-x" is allowed only because/],
      ['another date than the one decided', held(day(-2)), [decision], 1, /no longer on the register as recorded/],
      ['a decision nobody signed', held(day(4)), [{ ...decision, decidedBy: '' }], 1, /decisions\[0\]/],
    ];
    for (const [name, register, decisions, code, says] of cases) {
      const got = run(register, decisions);
      expect(`cli: ${name}`, got.code === code && says.test(got.out), `exit ${got.code}\n${got.out}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (failed > 0) {
  console.error(`\n✖ CEC approvals validator self-test failed — ${failed} case(s).`);
  process.exit(1);
}
console.log(`✓ CEC approvals validator self-test passed (${cases.length} cases).`);
process.exit(0);
