#!/usr/bin/env node
/**
 * Non-vacuity proof for the CEC approvals registry validator (GP-498), focused on the
 * catalogue ↔ registry consistency that closes the resolveCatalogCecHours concern: a positive
 * (or coercible-to-positive) catalogue cecHours without an approved registry entry MUST fail.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  findChangedCecHistory,
  findExpiringCecApprovals,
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
  ['a current approval ending on a day that does not exist fails', renewed(undefined, { expiresAt: '2029-02-30' }), courses(2), [/"expiresAt" must be a real date/]],
  ['a current approval ending in a year with no day fails', renewed(undefined, { expiresAt: '2029' }), courses(2), [/"expiresAt" must be a real date/]],
  ['a current approval starting at a time with no zone fails', renewed(undefined, { approvedAt: '2026-01-01T09:00:00' }), courses(2), [/must record "approvedAt" as a real date/]],
  ['a renewal with no end date fails', renewed([PRIOR], { expiresAt: null }), courses(2), [WINDOW('the current approval')]],
  ['earlier windows out of order fail', renewed([PRIOR, { ...PRIOR, approvedAt: '2020-01-01', expiresAt: '2023-01-01' }]), courses(2), [OVERLAP('priorPeriods\\[1\\]')]],
  ['an earlier window with part hours fails', renewed([{ ...PRIOR, approvedHours: 1.5 }]), courses(2), [/priorPeriods\[0\] must record "approvedHours" as a whole number/]],
  ['an earlier window with no hours fails', renewed([{ ...PRIOR, approvedHours: 0 }]), courses(2), [/priorPeriods\[0\] must record "approvedHours" as a whole number/]],
  ['an earlier window with no reference fails', renewed([{ ...PRIOR, iicrcReference: ' ' }]), courses(2), [/priorPeriods\[0\] must record "iicrcReference"/]],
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
  const OLDER = /an approval older than the first one on record was added/;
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
    ['an archived window with only its hours changed', reg(second, [first]), reg(second, [{ ...first, approvedHours: 2 }]), [LOST('R1')]],
    ['an archived window dropped at the next renewal', reg(second, [first]), reg(third, [second]), [LOST('R1')]],
    ['the middle of three windows dropped', reg(third, [first, second]), reg(third, [first]), [LOST('R2')]],
    ['an approval older than the first one added in front', reg(first), reg(first, [{ ...first, approvedAt: '2020-01-01', expiresAt: '2021-01-01' }]), [OLDER]],
    ['an approval older than an archived first one', reg(second, [first]), reg(second, [{ ...first, approvedAt: '2020-01-01', expiresAt: '2021-01-01' }, first]), [OLDER]],
    ['an expiry stretched instead of renewed', reg(first), reg({ ...first, expiresAt: '2030-01-18' }), [LOST('R1')]],
    ['a window cut back to a date already passed', reg(first), reg(pending, [{ ...first, expiresAt: '2026-06-01' }], 'not_submitted'), [LOST('R1')]],
    ['a status change that drops the window', reg(first), reg(pending, null, 'not_submitted'), [LOST('R1')]],
    ['a status change that leaves the window filled in', reg(first), reg(first, null, 'submitted'), [LOST('R1')]],
    ['a course removed from the register', reg(first), { approvals: [] }, [LOST('R1')]],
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

if (failed > 0) {
  console.error(`\n✖ CEC approvals validator self-test failed — ${failed} case(s).`);
  process.exit(1);
}
console.log(`✓ CEC approvals validator self-test passed (${cases.length} cases).`);
process.exit(0);
