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
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  findChangedCecHistory,
  findExpiringCecApprovals,
  findHoldWithNewApproval,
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
  const OLDER = /an approval older than one already on record was added/;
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
    ['a kept window with its hours changed', reg(first), reg(second, [{ ...first, approvedHours: 2 }]), [LOST('R1')]],
    ['a kept window with its reference changed', reg(first), reg(second, [{ ...first, iicrcReference: 'R9' }]), [LOST('R1')]],
    ['a kept window with its start changed', reg(first), reg(second, [{ ...first, approvedAt: '2024-02-18' }]), [LOST('R1')]],
    ['a second renewal typed over the first', reg(second, [first]), reg(third, [first]), [LOST('R2')]],
    ['an archived window dropped, the current one kept', reg(second, [first]), reg(second, []), [LOST('R1')]],
    ['an archived window with only its hours changed', reg(second, [first]), reg(second, [{ ...first, approvedHours: 2 }]), [OLDER, LOST('R1')]],
    ['an archived window dropped at the next renewal', reg(second, [first]), reg(third, [second]), [LOST('R1')]],
    ['the middle of three windows dropped', reg(third, [first, second]), reg(third, [first]), [LOST('R2')]],
    ['an approval older than the first one added in front', reg(first), reg(first, [{ ...first, approvedAt: '2020-01-01', expiresAt: '2021-01-01' }]), [OLDER]],
    ['an approval older than an archived first one', reg(second, [first]), reg(second, [{ ...first, approvedAt: '2020-01-01', expiresAt: '2021-01-01' }, first]), [OLDER]],
    ['an approval added in the gap between two', reg(second, [first]), reg(second, [first, { ...first, approvedAt: '2027-01-18', expiresAt: '2027-02-08', iicrcReference: 'R9' }]), [OLDER]],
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
    const errors = findChangedCecHistory(base, next, now);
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

// The end learners are given now may always stay, and only for the approval it belongs to.
{
  const now = new Date('2026-12-29T03:00:00Z');
  const older = { approvedHours: 1, approvedAt: '2021-01-18', expiresAt: '2024-01-18', iicrcReference: 'R0' };
  const real = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18', iicrcReference: 'R1' };
  const held = (end) => ({ approvals: [{ slug: 'course-x', status: 'not_submitted', approvedHours: null, priorPeriods: [older, { ...real, expiresAt: end }] }] });
  const active = held(real.expiresAt);
  const without = { approvals: [] };
  const errors = (past, next, current) => findChangedCecHistory(past, next, now, current).length;
  expect('now: a passed end that is live passes', errors(active, held('2026-12-01'), [held('2026-12-01'), active]) === 0);
  expect('now: a passed end that is not live fails', errors(active, held('2026-12-01'), [active, held('2026-12-01')]) === 1);
  expect('now: a live build without the course says nothing, so the newest served one decides', errors(active, held('2026-12-01'), [without, held('2026-12-01'), active]) === 0);
  expect('now: a later end than a served one fails', errors(held('2027-01-02'), held('2027-01-03'), [without, held('2027-01-02')]) === 1);
  // A later approval that is live says nothing about when an earlier one ended.
  const renewed = (end) => ({ approvals: [{ slug: 'course-x', status: 'approved', ...real, priorPeriods: [{ ...older, expiresAt: end }] }] });
  expect('now: an ended approval cannot be stretched because a newer one is live', errors(renewed('2023-06-01'), renewed('2027-01-10'), [renewed('2023-06-01')]) === 1);
}

// A new approval grants credit, so it needs its own proof. Each refused case differs from an accepted
// one in the field it is named for.
{
  const first = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18', iicrcReference: 'R1' };
  const second = { approvedHours: 2, approvedAt: '2027-02-08', expiresAt: '2030-02-08', iicrcReference: 'R2', evidence: 'email' };
  const proven = { ...first, iicrcReference: 'R0', approvedAt: '2027-02-08', expiresAt: '2027-03-08', evidence: 'letter' };
  const reg = (current, priorPeriods = [], status = 'approved') => ({
    approvals: [{ slug: 'Course-X', status, ...current, priorPeriods }],
  });
  const waiting = reg({ approvedHours: null }, [], 'submitted');
  const long = { courses: [{ slug: 'course-x', durationHours: 2 }] };
  const course = (durationHours) => ({ courses: [{ slug: 'course-x', durationHours }] });
  const later = { ...second, approvedAt: '2027-03-08' };
  const EVIDENCE = /must record its own "evidence"/;
  const REUSED = /uses the reference of another approval/;
  const NEVER = /is an earlier period of a course that has never been approved/;
  const UNSEEN = /no release we can see has ever given learners/;
  const UNTIMED = /the course has no numeric "durationHours"/;
  const rows = [
    // [name, registers on main and live, next, catalogue, expected problems]
    ['a first approval with its proof', [waiting], reg(second), long, []],
    ['a renewal with its proof', [reg(first)], reg(second, [first]), long, []],
    ['a hold, whose window is an old one ending early', [reg(first)], reg({ approvedHours: null }, [{ ...first, expiresAt: '2027-01-03' }], 'not_submitted'), course(undefined), []],
    ['a window only the live register holds', [waiting, reg(first)], reg(first), course(undefined), []],
    ['an earlier period with its own proof', [waiting], reg(later, [proven]), long, []],
    ['an earlier period with no evidence', [waiting], reg(later, [{ ...proven, evidence: undefined }]), long, [EVIDENCE]],
    ['an earlier period with blank evidence', [waiting], reg(later, [{ ...proven, evidence: ' ' }]), long, [EVIDENCE]],
    ['an earlier period with more hours than the course', [waiting], reg(later, [{ ...proven, approvedHours: 3 }]), long, [/has more hours than the course is long \(2\)/]],
    ['an earlier period pasted onto a course still waiting', [waiting], reg({ approvedHours: null }, [proven], 'submitted'), long, [NEVER]],
    ['a first approval that starts before the original list', [waiting], reg({ ...second, approvedAt: '2026-08-26' }), long, [/starts before 2026-08-27/]],
    ['a first approval that starts with the original list', [waiting], reg({ ...second, approvedAt: '2026-08-27' }), long, []],
    ['one approval split in two under one reference', [reg(first)], reg({ approvedHours: null }, [first, { ...proven, iicrcReference: ' r1 ' }], 'not_submitted'), long, [UNSEEN, REUSED]],
    ['an earlier period in the gap after the last approval', [reg(first)], reg(later, [first, proven]), long, [UNSEEN]],
    ['the same while the course is on hold', [reg(first)], reg({ approvedHours: null }, [first, proven], 'not_submitted'), long, [UNSEEN]],
    ['an earlier period that was served', [reg(first), reg(proven, [first])], reg(later, [first, proven]), long, []],
    ['a current approval recorded after its start', [reg(first)], reg(second, [first]), long, []],
    ['two new approvals under one reference', [waiting], reg({ ...later, iicrcReference: 'R0' }, [proven]), long, [REUSED, REUSED]],
    ['a first approval of a course with no length', [waiting], reg(second), course(undefined), [UNTIMED]],
    ['a first approval of a course with its length as text', [waiting], reg(second), course('2'), [UNTIMED]],
  ];
  for (const [name, known, next, catalog, problems] of rows) {
    const errors = findUnprovenApprovals(next, catalog, known);
    expect(`new approval: ${name} ${problems.length ? 'fails' : 'passes'}`, only(errors, problems), errors.join(' ') || 'nothing refused');
  }

  // Courses share a batch reference, so two may rightly hold the same approval. An earlier period that
  // this course has never had, and another one has, is a paste.
  {
    const batch = { ...first, approvedAt: '2027-02-08', expiresAt: '2027-03-08', iicrcReference: 'BATCH', evidence: 'letter' };
    const other = { slug: 'course-b', status: 'approved', ...batch };
    const pasted = { approvals: [...reg(later, [first, batch]).approvals, other] };
    const known = { approvals: [...reg(first).approvals, other] };
    const both = { courses: [...long.courses, { slug: 'course-b', durationHours: 2 }] };
    const said = (next, ...k) => findUnprovenApprovals(next, both, k);
    expect('new approval: another course\'s approval beside a valid renewal fails', only(said(pasted, known), [/is the approval recorded for "course-b"/]), said(pasted, known).join(' '));
    expect('new approval: the same when only the served register holds the owner', only(said({ approvals: [pasted.approvals[0]] }, known), [/is the approval recorded for "course-b"/]));
    const sameBatch = { approvals: [...reg({ ...batch }).approvals, other] };
    expect('new approval: two courses approved in one batch pass', only(said(sameBatch, waiting), []), said(sameBatch, waiting).join(' '));
  }

  // An early end and a new approval may not wait on the same release.
  const BOTH = /ends one approval early and adds another/;
  const early = { ...first, expiresAt: '2027-01-03' };
  const pairs = [
    ['an early end alone', reg(first), reg({ approvedHours: null }, [early], 'not_submitted'), []],
    ['a new approval alone', reg(first), reg(second, [first]), []],
    ['an early end and a new approval together', reg(first), reg(second, [early]), [BOTH]],
    ['a new approval once the early end is live', reg({ approvedHours: null }, [early], 'not_submitted'), reg(second, [early]), []],
  ];
  for (const [name, live, next, problems] of pairs) {
    const errors = findHoldWithNewApproval(live, next, [live]);
    expect(`together: ${name} ${problems.length ? 'fails' : 'passes'}`, only(errors, problems), errors.join(' ') || 'nothing refused');
  }
}

// The real command, end to end: its own files in a throwaway repository, a checkout as shallow as
// GitHub's, and GitHub's own values for each event. Only the date and the network are stand-ins.
{
  const dir = mkdtempSync(join(tmpdir(), 'cec-cli-'));
  const here = dirname(fileURLToPath(import.meta.url));
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const origin = join(dir, 'origin');
  const REGISTER = 'data/seed/cec-approvals.json';
  const CATALOGUE = 'data/seed/courses-catalog.json';
  const window = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18', iicrcReference: 'R1', evidence: 'list' };
  const active = { approvals: [{ slug: 'course-x', status: 'approved', ...window }] };
  const hold = (expiresAt, changes = {}) => ({
    approvals: [
      { slug: 'course-x', status: 'not_submitted', approvedHours: null, priorPeriods: [{ ...window, expiresAt, ...changes }] },
    ],
  });
  const catalogue = {
    courses: [
      { slug: 'course-x', durationHours: 1, cecHours: 0 },
      { slug: 'course-y', durationHours: 1, cecHours: 0 },
    ],
  };
  git(dir, 'init', '--quiet', '--initial-branch=main', origin);
  cpSync(here, join(origin, 'scripts'), {
    recursive: true,
    filter: (from) => from === here || /(check-cec-approvals\.mjs|[\\/]lib|is-entry-point\.mjs|cec-release-record\.mjs)$/.test(from),
  });
  mkdirSync(join(origin, 'src/lib/seed'), { recursive: true });
  cpSync(join(here, '../src/lib/seed/cec-windows.mjs'), join(origin, 'src/lib/seed/cec-windows.mjs'));
  mkdirSync(join(origin, 'config/fixtures'), { recursive: true });
  writeFileSync(join(origin, 'config/fixtures/cec-approvals-2026-08-27.json'), JSON.stringify(active));
  let clock = Date.parse('2026-12-20T00:00:00Z') / 1000;
  const commit = (register, repo = origin) => {
    mkdirSync(join(repo, 'data/seed'), { recursive: true });
    writeFileSync(join(repo, REGISTER), typeof register === 'string' ? register : JSON.stringify(register));
    writeFileSync(join(repo, CATALOGUE), JSON.stringify(catalogue));
    git(repo, 'add', '-A');
    const at = `${(clock += 60)} +0000`;
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--no-verify', '--allow-empty', '-m', 'x'], {
      cwd: repo, stdio: 'ignore', env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at },
    });
    return git(repo, 'rev-parse', 'HEAD');
  };
  const before = commit(active);

  // Loaded ahead of the real script: the given date, and a network that knows only two services.
  const stand = join(dir, 'stand-ins.mjs');
  writeFileSync(
    stand,
    `const f = JSON.parse(process.env.STAND_INS);
const Real = Date;
globalThis.Date = class extends Real {
  constructor(...a) { super(...(a.length ? a : [f.now])); }
  static now() { return Real.parse(f.now); }
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  console.log('ASKED ' + u.host + u.pathname);
  if (u.host === 'carsi.com.au') return f.live ? json({ build: { commit: f.live } }) : new Response('down');
  if (u.host !== 'api.github.com' || !f.runs) return json({}, 500);
  if (f.tokenRefused && init.headers.authorization) return json({}, 403);
  const jobs = /runs\\/(\\d+)\\/jobs$/.exec(u.pathname);
  if (jobs) {
    const list = f.runs[jobs[1]].jobs.map(([name, conclusion], id) => ({ id, name, conclusion }));
    const [p, n] = [Number(u.searchParams.get('page')), f.jobPageSize ?? 100];
    return json({ total_count: list.length, jobs: list.slice((p - 1) * n, p * n) });
  }
  const [from, to] = u.searchParams.get('created').split('..').map((d) => Real.parse(d));
  const all = f.runs.map((r, id) => ({ id, created_at: r.at, updated_at: r.ended ?? r.at, ...r })).filter((r) => Real.parse(r.at) >= from && Real.parse(r.at) <= to);
  const page = f.samePage ? 1 : Number(u.searchParams.get('page'));
  const size = f.pageSize ?? 100;
  return json({ total_count: f.total ?? (all.length > (f.most ?? 1000) ? 1001 : all.length), workflow_runs: all.slice((page - 1) * size, page * size) });
};
`
  );
  const DEPLOY = 'Deploy to DigitalOcean';
  const run = (sha, deploy, { smoke = deploy === 'success' ? 'success' : 'skipped', at = '2026-12-20T06:00:00Z', ...rest } = {}) => ({
    at, conclusion: deploy === 'success' ? smoke : deploy, display_title: `Deploy Production for ${sha}`, head_sha: before,
    jobs: [[DEPLOY, deploy], ['Live smoke (Playwright, read-only)', smoke]], ...rest,
  });
  const deployment = (sha, phase, createdAt = '2026-12-20T06:00:00Z') => ({ commit: sha, phase, createdAt });
  const FIRST = deployment(before, 'SUPERSEDED', '2026-12-01T00:00:00Z');

  let n = 0;
  /** Run the command as one GitHub event would, on `register`, and return its exit code and output. */
  const cli = (event, register, { now, live, record, args = [], ...network }) => {
    const work = join(dir, `work-${(n += 1)}`);
    const tip = git(origin, 'rev-parse', 'HEAD');
    if (event !== 'pull_request' && event !== 'local') commit(register);
    const full = event === 'release' || event === 'local';
    git(dir, 'clone', '--quiet', ...(full ? [] : ['--depth=1']), `file://${origin}`, work);
    if (event === 'pull_request' || event === 'local') {
      git(work, 'checkout', '--quiet', '--detach');
      commit(register, work);
    }
    const file = join(work, 'record.json');
    if (record !== undefined) writeFileSync(file, JSON.stringify(record));
    const { CI: _ci, GITHUB_BASE_REF: _base, GH_TOKEN: _token, CEC_RELEASE_RECORD: _record, ...clean } = process.env;
    const github = {
      pull_request: { CI: 'true', GITHUB_EVENT_NAME: 'pull_request', GITHUB_BASE_REF: 'main', GITHUB_HEAD_REF: 'x', GITHUB_REF: 'refs/pull/1/merge', GH_TOKEN: 't' },
      push: { CI: 'true', GITHUB_EVENT_NAME: 'push', GITHUB_BASE_REF: '', GITHUB_REF: 'refs/heads/main', GH_TOKEN: 't' },
      release: { CI: 'true', GITHUB_EVENT_NAME: 'workflow_run', GITHUB_BASE_REF: '', GITHUB_REF: 'refs/heads/main', CEC_RELEASE_RECORD: file },
      local: {},
    }[event];
    const done = spawnSync(process.execPath, ['--import', pathToFileURL(stand).href, join(work, 'scripts/check-cec-approvals.mjs'), ...args], {
      encoding: 'utf8',
      env: { ...clean, ...github, STAND_INS: JSON.stringify({ now, live, ...network }) },
    });
    git(origin, 'reset', '--quiet', '--hard', tip);
    const shallow = git(work, 'rev-parse', '--is-shallow-repository') === 'true';
    rmSync(work, { recursive: true, force: true });
    const out = done.stdout + done.stderr;
    const errors = done.stderr.split('\n').filter((l) => l.startsWith('  ')).map((l) => l.trim());
    return { code: done.status, out, errors, shallow };
  };
  const check = (name, result, problems, says) => {
    const ok = result.code === (problems.length ? 1 : 0) && only(result.errors, problems) && (!says || says.test(result.out));
    expect(`cli: ${name} ${problems.length ? 'is refused' : 'passes'}`, ok, `exit ${result.code}\n${result.out}`);
  };
  /** The same change, as the pull request and as the push that would release it. */
  const both = (name, register, facts, problems, says) => {
    for (const event of ['pull_request', 'push']) {
      const result = cli(event, register, facts);
      check(`${name}, ${event}`, result, problems, says);
      expect(`cli: ${name}, ${event} asks the live site`, result.out.includes('ASKED carsi.com.au/api/health'));
    }
  };
  /** The approval learners were served, ending on this date, is reported as changed. */
  const LOST = (end) => new RegExp(`to ${end}, reference "R1" is no longer on the register as recorded.*released\\.$`);
  /** The same for one main has held, because the record of releases does not say what was served. */
  const UNSHOWN = (end, why) =>
    new RegExp(`to ${end}, reference "R1" is no longer on the register.*it cannot be shown which registers were live \\(.*${why}`);
  const at = (date) => `${date}T03:00:00Z`;

  both('the first hold', hold('2026-12-29'), { now: at('2026-12-26'), live: before }, []);
  // An unreadable live site must still be able to receive the release that repairs it.
  both('an unchanged register while the live site is down', active, { now: at('2026-12-26'), live: null }, [], /CEC live register not compared/);

  // The hold is merged and its release fails, so the live site still runs `before`.
  const held = commit(hold('2026-12-29'));
  const failed = { live: before, runs: [run(held, 'failure')] };
  both('an unrelated change while the date is ahead', hold('2026-12-29'), { now: at('2026-12-27'), ...failed }, []);
  // Only the live register can show this one: main already holds the date.
  both('an unrelated change after the date has passed', hold('2026-12-29'), { now: at('2026-12-29'), ...failed }, [LOST('2027-01-18')]);
  both('the date moved after it passed', hold('2027-01-02'), { now: at('2026-12-29'), ...failed }, [], /1 release\(s\) since then failed/);
  both('the date moved before it passed', hold('2027-01-02'), { now: at('2026-12-27'), ...failed }, []);
  both('the hold taken back', active, { now: at('2026-12-29'), ...failed }, []);
  both('the date moved, but under a day away', hold('2026-12-30'), { now: at('2026-12-29'), ...failed }, [LOST('2027-01-18')]);
  both('the date moved past the real end', hold('2027-02-01'), { now: at('2026-12-29'), ...failed }, [LOST('2027-01-18')]);
  both('the date moved and the hours changed', hold('2027-01-02', { approvedHours: 2 }), { now: at('2026-12-29'), ...failed }, [LOST('2027-01-18')]);
  both('the date moved and the reference changed', hold('2027-01-02', { iicrcReference: 'R9' }), { now: at('2026-12-29'), ...failed }, [LOST('2027-01-18')]);
  both('the date moved and the start changed', hold('2027-01-02', { approvedAt: '2024-02-18' }), { now: at('2026-12-29'), ...failed }, [LOST('2027-01-18')]);
  both('the date moved while the live site cannot be read', hold('2027-01-02'), { now: at('2026-12-29'), ...failed, live: null }, [], /1 release\(s\) since then failed/);
  both('the date moved after it was served, while the live site cannot be read', hold('2027-01-02'), { now: at('2026-12-29'), live: null, runs: [run(held, 'success')] }, [LOST('2026-12-29')]);

  // The site is down, so main's history is all there is. The record of releases still has to show it.
  both('a passed hold, unchanged, while the live site is down', hold('2026-12-29'), { now: at('2026-12-29'), live: null, runs: [run(held, 'success')] }, [], /CEC live register not compared/);
  both('the same when the record cannot be read either', hold('2026-12-29'), { now: at('2026-12-29'), live: null, runs: null }, [UNSHOWN('2027-01-18', 'answered 500')]);

  // Was the earlier date ever live? A rollback reports the old register too, so GitHub is asked.
  const move = (facts) => ({ now: at('2026-12-29'), live: before, ...facts });
  both('the date moved after a rollback', hold('2027-01-02'), move({ runs: [run(held, 'success')] }), [LOST('2026-12-29')]);
  both('the date moved after a release whose live smoke failed', hold('2027-01-02'), move({ runs: [run(held, 'success', { smoke: 'failure' })] }), [LOST('2026-12-29')]);
  both('the date moved after a manual release', hold('2027-01-02'), move({ runs: [run(held, 'success', { display_title: 'Deploy Production for main (manual)', head_sha: held })] }), [LOST('2026-12-29')]);
  both('the hold taken back after a rollback', active, move({ runs: [run(held, 'success')] }), []);
  both('the date moved, only the older register released', hold('2027-01-02'), move({ runs: [run(before, 'success')] }), []);
  both('the date moved, release run never started', hold('2027-01-02'), move({ runs: [run(held, 'skipped')] }), [], /^(?![\s\S]*since then failed)/);
  both('the date moved, the deploy job failed beside one that passed', hold('2027-01-02'), move({ runs: [run(held, 'failure', { jobs: [[DEPLOY, 'failure'], ['Another job', 'success']] })] }), [], /since then failed/);
  both("the date moved, GitHub's clock behind the commit's", hold('2027-01-02'), move({ runs: [run(held, 'success', { at: '2026-12-19T23:30:00Z' })] }), [LOST('2026-12-29')]);
  both('the date moved, the hold released on the second page', hold('2027-01-02'), move({ pageSize: 1, runs: [run(before, 'success'), run(held, 'success')] }), [LOST('2026-12-29')]);
  both('the date moved, the record cannot be read', hold('2027-01-02'), move({ runs: null }), [UNSHOWN('2026-12-29', 'answered 500')]);
  both('the date moved, a release names no commit', hold('2027-01-02'), move({ runs: [run(held, 'success', { display_title: 'x', head_sha: null })] }), [UNSHOWN('2026-12-29', 'which commit')]);
  both("the date moved, CI's token may not list releases", hold('2027-01-02'), move({ tokenRefused: true, runs: [run(held, 'success')] }), [LOST('2026-12-29')]);

  // The release job: DigitalOcean's record, today's date, whatever CI said before.
  const ship = (name, register, now, record, problems, says) => check(`release, ${name}`, cli('release', register, { now, live: 'not asked', record }), problems, says);
  const NOW = at('2026-12-29');
  ship('a failed hold corrected', hold('2027-01-02'), NOW, { live: before, deployments: [FIRST, deployment(held, 'ERROR')] }, [], new RegExp(`live now \\(${before.slice(0, 8)}\\)`));
  const whole = cli('release', active, { now: NOW, record: { live: before, deployments: [FIRST] } });
  expect('cli: the release checkout keeps its whole history', whole.code === 0 && !whole.shallow, whole.out);
  ship('a cancelled hold corrected', hold('2027-01-02'), NOW, { live: before, deployments: [FIRST, deployment(held, 'CANCELED')] }, []);
  ship('the same correction retried after its date passed', hold('2027-01-02'), at('2027-01-03'), { live: before, deployments: [FIRST, deployment(held, 'ERROR')] }, [LOST('2027-01-18')]);
  ship('a correction overtaken by the hold it corrects', hold('2027-01-02'), NOW, { live: held, deployments: [FIRST, deployment(held, 'ACTIVE')] }, [LOST('2026-12-29')]);
  for (const phase of ['SUPERSEDED', 'ACTIVE', 'DEPLOYING', 'UNKNOWN', undefined]) {
    ship(`a hold that was ${phase}, then rolled back`, hold('2027-01-02'), NOW, { live: before, deployments: [FIRST, deployment(held, phase)] }, [LOST('2026-12-29')]);
  }
  ship('no list of deployments', hold('2027-01-02'), NOW, { live: before, deployments: null }, [UNSHOWN('2026-12-29', 'could not be read')]);
  ship('an empty list of deployments', hold('2027-01-02'), NOW, { live: before, deployments: [] }, [UNSHOWN('2026-12-29', 'could not be read')]);
  ship('a list that starts too late', hold('2027-01-02'), NOW, { live: before, deployments: [deployment(before, 'ACTIVE')] }, [UNSHOWN('2026-12-29', 'far enough')]);
  ship('a deployment with no commit', hold('2027-01-02'), NOW, { live: before, deployments: [FIRST, deployment(null, 'SUPERSEDED')] }, [UNSHOWN('2026-12-29', 'which commit')]);
  ship('an unchanged live register with no list', active, NOW, { live: before, deployments: null }, []);
  // The correction reached main but not live, and an unrelated change follows it: main now holds the
  // later date already, so only main's history shows that it was ever moved.
  const corrected = commit(hold('2027-01-02'));
  ship('an unrelated change after a refused correction', hold('2027-01-02'), NOW, { live: before, deployments: [FIRST, deployment(held, 'SUPERSEDED')] }, [LOST('2026-12-29')]);
  both('a second correction after a second failed release', hold('2027-01-06'), { now: at('2027-01-02'), live: before, runs: [run(held, 'failure'), run(corrected, 'failure')] }, []);
  both('a second correction after the first was live', hold('2027-01-06'), { now: at('2027-01-02'), live: before, runs: [run(held, 'failure'), run(corrected, 'success')] }, [LOST('2027-01-02')]);

  // The later date is on main and was refused. A retry that cannot see what is live must refuse it too.
  ship('a refused correction retried, live unknown', hold('2027-01-02'), NOW, { live: '', deployments: [FIRST, deployment(held, 'SUPERSEDED')] }, [LOST('2026-12-29')]);
  ship('a refused correction retried, nothing readable', hold('2027-01-02'), NOW, { live: '', deployments: null }, [UNSHOWN('2026-12-29', 'could not be read')]);
  // The hold is served and over. Everything after it is measured against what is live, not the past.
  ship('an unrelated change long after a hold was served', hold('2026-12-29'), at('2027-02-01'), { live: held, deployments: [FIRST, deployment(held, 'ACTIVE')] }, []);
  ship('the same, live unknown', hold('2026-12-29'), at('2027-02-01'), { live: '', deployments: [{ ...FIRST, createdAt: '2026-12-19T00:00:00Z' }, FIRST, deployment(before, 'SUPERSEDED', '2026-12-20T05:00:00Z'), deployment(held, 'SUPERSEDED')] }, []);
  ship('a passed hold rolled back, released again', hold('2026-12-29'), at('2027-02-01'), { live: before, deployments: [FIRST, deployment(held, 'SUPERSEDED')] }, [LOST('2027-01-18')]);
  ship('the register that is live after a rollback', active, at('2027-01-05'), { live: before, deployments: null }, []);

  // Three days and three merges later, the hold is further back than CI's two commits.
  const tip = git(origin, 'rev-parse', 'HEAD');
  clock += 3 * 24 * 60 * 60;
  for (const end of ['2027-01-02', '2027-01-03', '2027-01-04']) commit(hold(end));
  both('a later correction, with the live hold three merges back', hold('2027-01-06'), { now: at('2027-01-02'), live: before, runs: [run(held, 'success')] }, [LOST('2026-12-29')]);
  git(origin, 'reset', '--quiet', '--hard', tip);

  // The hold is live and the correction failed. The live date is under a day away, then past.
  for (const day of ['2026-12-28', '2027-01-05']) {
    const facts = { now: at(day), live: held, runs: [run(held, 'success'), run(corrected, 'failure')] };
    both(`putting back the date that is live, on ${day}`, hold('2026-12-29'), facts, []);
    both(`keeping a later date than the live one, on ${day}`, hold('2027-01-02'), facts, [LOST('2026-12-29')]);
    both(`a live hold taken back, on ${day}`, active, facts, [LOST('2026-12-29')]);
  }

  // New approvals, through the command.
  const renewal = { status: 'approved', approvedHours: 1, approvedAt: '2027-02-08', expiresAt: '2030-02-08', iicrcReference: 'R2', evidence: 'letter' };
  git(origin, 'reset', '--quiet', '--hard', before);
  const facts = { now: at('2026-12-29'), live: before };
  const renewed = (end) => ({ approvals: [{ slug: 'course-x', ...renewal, priorPeriods: [{ ...window, expiresAt: end }] }] });
  both('a renewal', renewed('2027-01-18'), facts, []);
  both('a hold and a renewal in one change', renewed('2027-01-03'), facts, [/ends one approval early and adds another/]);
  const withY = (y) => ({ approvals: [...active.approvals, { slug: 'course-y', ...y }] });
  both('a first approval', withY(renewal), facts, []);
  both('a period pasted onto a course never approved', withY({ status: 'submitted', approvedHours: null, priorPeriods: [{ ...window, approvedAt: '2026-09-01' }] }), facts, [/never been approved/]);
  // Main lost a course's record that live still has. Putting it back is not a new approval.
  const kept = commit(withY({ status: 'submitted', approvedHours: null, priorPeriods: [{ ...window, approvedAt: '2026-09-01' }] }));
  commit(active);
  both('a record only the live site holds, put back', withY({ status: 'submitted', approvedHours: null, priorPeriods: [{ ...window, approvedAt: '2026-09-01' }] }), { ...facts, live: kept }, []);
  git(origin, 'reset', '--quiet', '--hard', before);

  // Course Y was approved and served, then the site was rolled back to a build from before Y. The
  // live register cannot show what Y's learners were given; the list of deployments can.
  const early = { ...renewal, approvedAt: '2026-09-01', expiresAt: '2029-09-01' };
  const next = { ...renewal, approvedAt: '2029-09-01', expiresAt: '2032-09-01', iicrcReference: 'R3' };
  const { status: _status, ...period } = early;
  const heldY = (end, current = { status: 'not_submitted', approvedHours: null }) =>
    withY({ ...current, priorPeriods: [{ ...period, expiresAt: end }] });
  const Y = (end) => new RegExp(`"course-y": the approval of .* to ${end}, reference "R2" is no longer on the register`);
  const TOGETHER = /"course-y": this ends one approval early and adds another/;
  const approvedY = commit(withY(early));
  const onHold = commit(heldY('2027-01-02'));
  const [yLive, yHold] = ['2026-12-27T00:00:00Z', '2026-12-28T00:00:00Z'];
  const rolledBack = (...rest) => ({ live: before, deployments: [FIRST, deployment(approvedY, 'SUPERSEDED', yLive), ...rest] });
  const failedHold = deployment(onHold, 'ERROR', yHold);
  const servedHold = deployment(onHold, 'SUPERSEDED', yHold);
  ship('Y kept after a rollback to before it', withY(early), NOW, rolledBack(), []);
  ship('Y dropped after a rollback to before it', active, NOW, rolledBack(), [Y('2029-09-01')]);
  ship('a hold on Y that never ran and has passed, after that rollback', heldY('2027-01-02'), at('2027-01-05'), rolledBack(failedHold), [Y('2029-09-01')]);
  ship('a hold on Y that did run and has passed, after that rollback', heldY('2027-01-02'), at('2027-01-05'), rolledBack(servedHold), []);
  // An undated release cannot say what learners were given last, so it gives back no credit.
  ship('the first date of Y restored because an undated release held it', withY(early), NOW, { live: before, deployments: [FIRST, deployment(approvedY, 'SUPERSEDED', null), servedHold] }, [Y('2027-01-02')]);
  // No proof is a refusal, even for a register that matches live: Y's learners were given that credit.
  // Both versions of Y that main has held are named: the hold and the approval before it.
  const unproven = (why) =>
    ['2027-01-02', '2029-09-01'].map((end) => new RegExp(`${Y(end).source}.*it cannot be shown which registers were live \\(.*${why}`));
  ship('Y dropped, matching live, with no list', active, NOW, { live: before, deployments: null }, unproven('could not be read'));
  ship('Y dropped, matching live, with an empty list', active, NOW, { live: before, deployments: [] }, unproven('could not be read'));
  ship('Y dropped, matching live, on a list that starts too late', active, NOW, { live: before, deployments: [deployment(before, 'ACTIVE', '2026-12-28T00:00:00Z')] }, unproven('far enough'));
  ship('Y dropped, live and list both unreadable', active, NOW, { live: '', deployments: null }, unproven('could not be read'));
  ship('Y dropped, with a list that shows it never ran', active, NOW, { live: before, deployments: [FIRST, deployment(approvedY, 'ERROR', yLive), failedHold] }, []);
  ship('the register kept while the code is rolled back, with no list', heldY('2027-01-02'), NOW, { live: before, deployments: null }, []);
  both('Y dropped, matching live, when the record cannot be read', active, { ...facts, runs: null }, unproven('answered 500'));
  // Only the failed hold is in doubt, so the list need not reach back to the first version of all.
  ship('a failed hold on Y corrected, on a list that starts days before it', heldY('2027-01-05'), NOW, { live: approvedY, deployments: [deployment(approvedY, 'ACTIVE'), failedHold] }, []);
  ship('a hold on Y still days away, after that rollback', heldY('2027-01-02'), NOW, rolledBack(failedHold), []);
  ship('a hold and a renewal of Y together, after that rollback', heldY('2027-01-03', next), NOW, rolledBack(), [TOGETHER]);
  // The failed hold and the renewal are separate commits, so the parent already holds the early end.
  ship('a renewal of Y after its hold failed', heldY('2027-01-02', next), NOW, { live: approvedY, deployments: [FIRST, deployment(approvedY, 'ACTIVE', yLive), failedHold] }, [TOGETHER]);
  ship('a renewal of Y once its hold is live', heldY('2027-01-02', next), NOW, { live: onHold, deployments: [FIRST, deployment(approvedY, 'SUPERSEDED', yLive), servedHold] }, []);
  const renewedY = commit(heldY('2027-01-02', next));
  ship('a hold and a renewal of Y that both ran, rolled back, released again', heldY('2027-01-02', next), NOW, rolledBack(servedHold, deployment(renewedY, 'SUPERSEDED', yHold)), []);
  git(origin, 'reset', '--quiet', '--hard', approvedY);
  const renewedEarly = commit(heldY(early.expiresAt, next));
  ship('a hold on Y whose renewal is already live', heldY('2027-01-03', next), NOW, { live: renewedEarly, deployments: [FIRST, deployment(approvedY, 'SUPERSEDED', yLive), deployment(renewedEarly, 'ACTIVE', yHold)] }, []);
  git(origin, 'reset', '--quiet', '--hard', approvedY);
  ship('a first hold on Y with its renewal, after that rollback', heldY('2027-01-03', next), NOW, rolledBack(), [TOGETHER]);
  git(origin, 'reset', '--quiet', '--hard', before);

  // A build that main never held is live. Its register counts like any other that was served.
  const offMain = commit(withY(early));
  git(origin, 'reset', '--quiet', '--hard', before);
  both('Y dropped while a build from outside main has it live', active, { ...facts, live: offMain, runs: [] }, [Y('2029-09-01')]);

  both('one approval continued under the same reference', { approvals: [{ slug: 'course-x', status: 'not_submitted', approvedHours: null, priorPeriods: [window, { ...window, approvedAt: '2027-01-18', expiresAt: '2027-02-08', evidence: 'x' }] }] }, facts, [/no release we can see has ever given learners/, /uses the reference of another approval/]);


  // ---- What learners were really given (Codex review of 43270360).
  git(origin, 'reset', '--quiet', '--hard', before);
  const NOTHING_CHANGED = /every approval is the same as on main \([a-f0-9]{8}\)/;
  const RAN = '2026-12-27T00:00:00Z';
  // A build started by hand from outside main gave learners Y's credit and was then rolled back. Main
  // never held Y, so nothing main has held disagrees with a register that lacks it.
  const byHand = commit(withY(early));
  git(origin, 'reset', '--quiet', '--hard', before);
  const afterByHand = { live: before, deployments: [FIRST, deployment(byHand, 'SUPERSEDED', RAN), deployment(before, 'ACTIVE', '2026-12-27T01:00:00Z')] };
  ship('Y missing after a build by hand gave it', active, NOW, afterByHand, [Y('2029-09-01')]);
  ship('Y recorded after a build by hand gave it', withY(early), NOW, afterByHand, [], /1 course\(s\) differ from main .*allowed: course-y/);
  ship('Y missing when that build failed', active, NOW, { live: before, deployments: [FIRST, deployment(byHand, 'ERROR', RAN)] }, [], NOTHING_CHANGED);
  both('Y missing after a release from outside main gave it', active, { ...facts, runs: [run(byHand, 'success')] }, [Y('2029-09-01')]);
  // A build nobody can read is said out loud. It blocks a change, not a release that changes nothing.
  const lost = deployment('f'.repeat(40), 'SUPERSEDED', RAN);
  ship('nothing changed beside a build that cannot be read', active, NOW, { live: before, deployments: [FIRST, lost] }, [], /release record not compared.*1 release\(s\) we cannot read/);
  ship('nothing changed and no list', active, NOW, { live: before, deployments: null }, [], /release record not compared.*could not be read/);

  // A build still on its way is protected, but nobody has been given what it holds.
  const waitingHold = commit(hold('2026-12-29'));
  for (const phase of ['PENDING_BUILD', 'BUILDING', 'DEPLOYING', 'UNKNOWN', undefined]) {
    ship(`an overdue hold that is ${phase}`, hold('2026-12-29'), NOW, { live: before, deployments: [FIRST, deployment(waitingHold, phase)] }, [LOST('2027-01-18')]);
  }
  ship('an overdue hold on its way, live unknown', hold('2026-12-29'), NOW, { live: '', deployments: [{ ...FIRST, createdAt: '2026-12-01T00:00:00Z' }, deployment(before, 'SUPERSEDED', '2026-12-20T05:00:00Z'), deployment(waitingHold, 'DEPLOYING')] }, [LOST('2027-01-18')]);
  // Going back to the date that is live is no way around a hold that may be live in a moment.
  for (const phase of ['PENDING_BUILD', 'BUILDING', 'PENDING_DEPLOY', 'DEPLOYING']) {
    ship(`the first date restored while a hold is ${phase}`, active, NOW, { live: before, deployments: [FIRST, deployment(waitingHold, phase)] }, [LOST('2026-12-29')]);
  }
  ship('the first date restored once that hold failed', active, NOW, { live: before, deployments: [FIRST, deployment(waitingHold, 'ERROR')] }, []);
  // Live moved between the two reads: the list, read second, says what is live.
  ship('an overdue hold that went live between the two reads', hold('2026-12-29'), NOW, { live: before, deployments: [FIRST, deployment(waitingHold, 'ACTIVE')] }, []);
  ship('an overdue hold rolled back between the two reads', hold('2026-12-29'), NOW, { live: waitingHold, deployments: [deployment(before, 'ACTIVE', '2026-12-01T00:00:00Z'), deployment(waitingHold, 'SUPERSEDED')] }, [LOST('2027-01-18')]);
  // New evidence for an approval is named, so nobody reads "every approval is the same".
  git(origin, 'reset', '--quiet', '--hard', before);
  ship('an approval whose evidence was rewritten', { approvals: [{ ...active.approvals[0], evidence: 'another letter' }] }, NOW, { live: before, deployments: [FIRST, deployment(before, 'ACTIVE')] }, [], /1 course\(s\) differ from main .*allowed: course-x/);
  // A register too long for git's usual one megabyte is still read.
  ship('an approval dropped from a very long register', { approvals: [{ slug: 'course-x', status: 'submitted' }] }, NOW, { live: commit({ ...active, note: 'x'.repeat(2_000_000) }), deployments: [FIRST] }, [LOST('2027-01-18')]);
  git(origin, 'reset', '--quiet', '--hard', before);
  const yApproved = commit(withY(early));
  const yWaiting = commit(heldY('2027-01-02'));
  const yRan = deployment(yApproved, 'ACTIVE', yLive);
  ship('a renewal of Y while its hold is on its way', heldY('2027-01-02', next), NOW, { live: yApproved, deployments: [FIRST, yRan, deployment(yWaiting, 'DEPLOYING', yHold)] }, [TOGETHER]);

  // The first approval of Y reached main and its release failed, so it excuses nothing that follows.
  git(origin, 'reset', '--quiet', '--hard', before);
  const never = commit(withY(early));
  const neverRan = { live: before, deployments: [FIRST, deployment(never, 'ERROR', RAN)] };
  const backdated = withY({ ...early, approvedAt: '2026-06-01' });
  const EARLY = /"course-y": the new approval of .* starts before 2026-08-27/;
  ship('a failed first approval corrected to an old start', backdated, NOW, neverRan, [EARLY]);
  both('the same, before release', backdated, { ...facts, runs: [run(before, 'success'), run(never, 'failure')] }, [EARLY]);
  ship('a failed first approval released again', withY(early), NOW, neverRan, []);
  ship('a failed first approval corrected to a later start', withY({ ...early, approvedAt: '2026-10-01' }), NOW, neverRan, [], /1 version\(s\) main has held were left out/);
  ship('a failed first approval turned into an earlier period', heldY(early.expiresAt), NOW, neverRan, [/earlier period of a course that has never been approved/]);
  git(origin, 'reset', '--quiet', '--hard', before);
  const tooLong = commit(withY({ ...next, priorPeriods: [{ ...period, approvedHours: 3 }] }));
  ship('an earlier period with too many hours, from a release that failed', withY({ ...next, priorPeriods: [{ ...period, approvedHours: 3 }] }), NOW, { live: before, deployments: [FIRST, deployment(tooLong, 'ERROR', RAN)] }, [/more hours than the course is long \(1\)/]);

  // A backdated first approval that reached main unchecked. Not being able to read the record, or a
  // record that is too short, is no excuse for it, and nor is main having held it.
  git(origin, 'reset', '--quiet', '--hard', before);
  const slipped = commit(backdated);
  const fails = deployment(slipped, 'ERROR', RAN);
  for (const [name, deployments] of [['read', [FIRST, fails]], ['unreadable', null], ['too short', [deployment(before, 'ACTIVE', '2026-12-28T00:00:00Z')]]]) {
    ship(`an unproven approval already on main, record ${name}`, backdated, NOW, { live: before, deployments }, [EARLY]);
  }
  both('an unproven approval already on main, GitHub answering 500', backdated, { ...facts, runs: null }, [EARLY]);
  // The founder's list needs no other proof, even when nothing can be read.
  git(origin, 'reset', '--quiet', '--hard', before);
  both('the original list, live down and no release listed', active, { now: NOW, live: null, runs: [] }, []);

  // One unreadable version on main's past is skipped and named. It does not stop every release.
  commit('{"approvals": [');
  both('the change that mends a broken register', active, facts, [], /once unreadable/);
  both('one that mends it but drops an approval', { approvals: [{ slug: 'course-x', status: 'submitted' }] }, facts, [new RegExp(LOST('2027-01-18').source.replace('.*released\\.$', ''))]);
  const mended = commit(active);
  ship('a register that was once unreadable', active, NOW, { live: mended, deployments: [FIRST, deployment(mended, 'ACTIVE')] }, [], /once unreadable.*It was skipped/);
  ship('an approval dropped after it', { approvals: [{ slug: 'course-x', status: 'submitted' }] }, NOW, { live: mended, deployments: [FIRST, deployment(mended, 'ACTIVE')] }, [LOST('2027-01-18')]);

  // A record that is not what it should be proves nothing.
  git(origin, 'reset', '--quiet', '--hard', before);
  const moved = commit(hold('2026-12-29'));
  const movedAt = clock;
  const correct = hold('2027-01-02');
  for (const createdAt of [0, 1766000000000, '2026-12-20', '2026-13-40T00:00:00Z']) {
    ship(`a deployment dated ${createdAt}`, correct, NOW, { live: before, deployments: [{ ...FIRST, createdAt }, deployment(moved, 'ERROR')] }, []);
    // It counts as the newest, so what it gave learners is protected whenever it ran.
    ship(`a hold that was live, dated ${createdAt}`, correct, NOW, { live: before, deployments: [FIRST, deployment(moved, 'SUPERSEDED', createdAt)] }, [LOST('2026-12-29')]);
  }
  // The other releases still prove what they gave, beside one that cannot be dated.
  ship('Y missing after a build by hand gave it, beside an undated release', active, NOW, { live: before, deployments: [...afterByHand.deployments, deployment(before, 'SUPERSEDED', 0)] }, [Y('2029-09-01')]);
  const record = (changes) => ({ now: NOW, live: before, runs: [run(before, 'success'), run(moved, 'failure')], ...changes });
  const once = (name, changes, problems, says) => check(name, cli('pull_request', correct, record(changes)), problems, says);
  once('GitHub lists the failed hold', {}, []);
  once('GitHub counts fewer than no runs', { total: -1 }, [UNSHOWN('2026-12-29', 'could not be read')]);
  once('GitHub counts more runs than it lists', { total: 3 }, [UNSHOWN('2026-12-29', 'incomplete')]);
  once('GitHub sends the first page twice', { pageSize: 1, samePage: true }, [UNSHOWN('2026-12-29', 'incomplete')]);
  // More runs than one search can list are asked for in halves.
  for (const [half, held, other] of [['first', '2026-12-21', '2026-12-28'], ['second', '2026-12-28', '2026-12-21']]) {
    once(`GitHub has more runs than it lists at once, the hold in the ${half} half`, { most: 1, runs: [run(moved, 'success', { at: `${held}T00:00:00Z` }), run(before, 'success', { at: `${other}T00:00:00Z` })] }, [LOST('2026-12-29')]);
  }
  once('GitHub gives a run a title that is not text', { runs: [run(before, 'success'), run(moved, 'failure', { display_title: 7 })] }, []);
  once('GitHub gives a run the date 30 February', { runs: [run(before, 'success'), run(moved, 'failure', { created_at: '2026-02-30T00:00:00Z' })] }, [UNSHOWN('2026-12-29', 'could not be read')]);
  once('GitHub lists more runs than it counts', { total: 1 }, [UNSHOWN('2026-12-29', 'could not be read')]);
  once('GitHub gives a run no date', { runs: [run(moved, 'success', { created_at: null })] }, [UNSHOWN('2026-12-29', 'could not be read')]);
  once('the deploy job is on the second page of jobs', { jobPageSize: 1, runs: [run(moved, 'success', { jobs: [['Another job', 'success'], [DEPLOY, 'success']] })] }, [LOST('2026-12-29')]);
  // A run started by hand releases what main holds when it gets there, not when it was started.
  const minutes = (n) => new Date((movedAt + n * 60) * 1000).toISOString();
  const manual = { display_title: 'Deploy Production for main (manual)', head_sha: before };
  once('main took the hold while a release by hand ran', { runs: [run(before, 'success', { ...manual, at: minutes(-5), ended: minutes(20) })] }, [LOST('2026-12-29')]);
  once('main took the hold after a release by hand ended', { runs: [run(before, 'success', { ...manual, at: minutes(-25), ended: minutes(-5) })] }, []);
  git(origin, 'reset', '--quiet', '--hard', before);

  // On a work machine nothing is asked of the network unless --live is given.
  commit(hold('2026-12-29'));
  const offline = cli('local', hold('2027-01-02'), { now: NOW, ...failed });
  check('a correction on a work machine', offline, [LOST('2026-12-29')], /run it again with --live/);
  expect('cli: a work machine asks nobody', !offline.out.includes('ASKED'), offline.out);
  check('a correction on a work machine with --live', cli('local', hold('2027-01-02'), { now: NOW, ...failed, args: ['--live'] }), []);

  // A register of the wrong shape is explained, never a crash.
  for (const [name, text, problem] of [
    ['approvals that are not a list', '{"approvals":"wrong"}', /must be an object with an "approvals" array/],
    ['an empty earlier period', JSON.stringify({ approvals: [{ ...active.approvals[0], priorPeriods: [null] }] }), /priorPeriods\[0\] must record "approvedAt"/],
    ['a date that is an object', JSON.stringify(withY({ ...renewal, expiresAt: { toString: null } })), /must record "approvedAt" before "expiresAt"/],
  ]) {
    const result = cli('push', text, facts);
    expect(`cli: ${name} is explained`, result.code === 1 && problem.test(result.errors[0] ?? '') && !/TypeError|\n\s+at |ASKED/.test(result.out), result.out);
  }

  rmSync(dir, { recursive: true, force: true });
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
    expect('live: a register of the wrong shape gives nothing', (await read(JSON.stringify({ build: { commit: commit({ approvals: 'wrong' }) } }))) === null);
    // GitHub checks out one commit, so the live one usually has to be fetched first.
    const shallow = join(root, 'shallow');
    git('clone', '--quiet', '--depth=1', `file://${root}`, shallow);
    const held = () => {
      try {
        execFileSync('git', ['cat-file', '-e', `${live}^{commit}`], { cwd: shallow, stdio: 'ignore' });
        return true;
      } catch {
        return false;
      }
    };
    expect('live: the shallow copy starts without the live commit', !held());
    const fetched = await readLiveRegistry(
      shallow,
      path,
      async () => new Response(JSON.stringify({ build: { commit: live } }))
    );
    expect(
      'live: a commit missing from a shallow copy is fetched and its register read',
      JSON.stringify(fetched) === JSON.stringify({ ref: live.slice(0, 8), registry: liveRegister }),
      JSON.stringify(fetched)
    );
    expect('live: a page that is not JSON gives nothing', (await read('<html>')) === null);
    expect('live: a commit given as a list gives nothing', (await read(JSON.stringify({ build: { commit: [live] } }))) === null);
    // Both of these name a real commit here, so only the check on the commit's form refuses them.
    for (const name of ['HEAD', live.slice(0, 12)]) {
      const body = JSON.stringify({ build: { commit: name } });
      expect(`live: "${name}" is not a full commit, so it gives nothing`, (await read(body)) === null);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (failed > 0) {
  console.error(`\n✖ CEC approvals validator self-test failed — ${failed} case(s).`);
  process.exit(1);
}
console.log(`✓ CEC approvals validator self-test passed (${cases.length} cases).`);
process.exit(0);
