#!/usr/bin/env node
/**
 * Non-vacuity proof for the CEC approvals registry validator (GP-498), focused on the
 * catalogue ↔ registry consistency that closes the resolveCatalogCecHours concern: a positive
 * (or coercible-to-positive) catalogue cecHours without an approved registry entry MUST fail.
 */
import { execFileSync } from 'node:child_process';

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

const cases = [
  // [name, registry, catalog, shouldFail]
  ['numeric positive WITHOUT approval fails', emptyRegistry, courses(5), true],
  ['coercible string "5" WITHOUT approval fails (the P1 gap)', emptyRegistry, courses('5'), true],
  ['string "0" is still non-numeric → fails closed', emptyRegistry, courses('0'), true],
  ['boolean cecHours fails closed', emptyRegistry, courses(true), true],
  ['numeric positive WITH approval passes', approvedRegistry, courses(2), false],
  ['zero cecHours passes (explicit not-approved)', emptyRegistry, courses(0), false],
  ['null cecHours passes', emptyRegistry, courses(null), false],
  ['a renewal that keeps its earlier window passes', renewed([PRIOR]), courses(2), false],
  ['earlier windows that are not a list fail', renewed(PRIOR), courses(2), true],
  ['an earlier window with no end date fails', renewed([{ ...PRIOR, expiresAt: null }]), courses(2), true],
  ['an earlier window that ends before it starts fails', renewed([{ ...PRIOR, expiresAt: '2022-01-01' }]), courses(2), true],
  ['an earlier window overlapping the current one fails', renewed([{ ...PRIOR, expiresAt: '2026-02-01' }]), courses(2), true],
  ['an earlier window dated with a time but no zone fails', renewed([{ ...PRIOR, expiresAt: '2025-12-31T00:00:00' }]), courses(2), true],
  ['an earlier window ending on a day that does not exist fails', renewed([{ ...PRIOR, expiresAt: '2025-02-30' }]), courses(2), true],
  ['a current approval ending on a day that does not exist fails', renewed([PRIOR], { expiresAt: '2029-02-30' }), courses(2), true],
  ['a current approval ending in a year with no day fails', renewed([PRIOR], { expiresAt: '2029' }), courses(2), true],
  ['a current approval starting at a time with no zone fails', { version: 1, approvals: [{ ...approvedRegistry.approvals[0], approvedAt: '2026-01-01T09:00:00' }] }, courses(2), true],
  ['earlier windows out of order fail', renewed([PRIOR, { ...PRIOR, approvedAt: '2020-01-01', expiresAt: '2023-01-01' }]), courses(2), true],
  ['an earlier window with part hours fails', renewed([{ ...PRIOR, approvedHours: 0.5 }]), courses(2), true],
  ['an earlier window with no reference fails', renewed([{ ...PRIOR, iicrcReference: ' ' }]), courses(2), true],
];

let failed = 0;
for (const [name, registry, catalog, shouldFail] of cases) {
  const { errors } = validateCecApprovals(registry, catalog);
  const didFail = errors.length > 0;
  if (didFail !== shouldFail) {
    console.error(
      `✖ ${name}: expected ${shouldFail ? 'FAIL' : 'PASS'}, got ${didFail ? 'FAIL' : 'PASS'}` +
        (errors.length ? `\n    ${errors.join('\n    ')}` : '')
    );
    failed++;
  }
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
const expect = (name, ok, detail) => {
  if (!ok) {
    console.error(`✖ ${name}${detail ? `: ${detail}` : ''}`);
    failed++;
  }
};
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
  const history = [
    // [name, base, next, shouldFail]
    ['an unchanged register', reg(first), reg(first), false],
    ['a renewal that keeps the old window', reg(first), reg(second, [first]), false],
    ['a pending renewal that keeps the old window', reg(first), reg(pending, [first], 'submitted'), false],
    ['a second renewal that keeps both', reg(second, [first]), reg(third, [first, second]), false],
    ['a credit put on hold from the day after tomorrow', reg(first), reg(pending, [{ ...first, expiresAt: '2026-12-29' }], 'not_submitted'), false],
    ['a credit put on hold from tomorrow, under a day away', reg(first), reg(pending, [{ ...first, expiresAt: '2026-12-28' }], 'not_submitted'), true],
    ['a credit put on hold from today', reg(first), reg(pending, [{ ...first, expiresAt: '2026-12-27' }], 'not_submitted'), true],
    ['a renewal typed over the old window', reg(first), reg(second), true],
    ['a kept window with its hours changed', reg(first), reg(second, [{ ...first, approvedHours: 2 }]), true],
    ['a kept window with its reference changed', reg(first), reg(second, [{ ...first, iicrcReference: 'R9' }]), true],
    ['a kept window with its start changed', reg(first), reg(second, [{ ...first, approvedAt: '2024-02-18' }]), true],
    ['a second renewal typed over the first', reg(second, [first]), reg(third, [first]), true],
    ['an archived window dropped, the current one kept', reg(second, [first]), reg(second, []), true],
    ['an archived window with only its hours changed', reg(second, [first]), reg(second, [{ ...first, approvedHours: 2 }]), true],
    ['an archived window dropped at the next renewal', reg(second, [first]), reg(third, [second]), true],
    ['the middle of three windows dropped', reg(third, [first, second]), reg(third, [first]), true],
    ['an approval older than the first one added in front', reg(first), reg(first, [{ ...first, approvedAt: '2020-01-01', expiresAt: '2021-01-01' }]), true],
    ['an approval older than an archived first one', reg(second, [first]), reg(second, [{ ...first, approvedAt: '2020-01-01', expiresAt: '2021-01-01' }, first]), true],
    ['an expiry stretched instead of renewed', reg(first), reg({ ...first, expiresAt: '2030-01-18' }), true],
    ['a window cut back to a date already passed', reg(first), reg(pending, [{ ...first, expiresAt: '2026-06-01' }], 'not_submitted'), true],
    ['a status change that drops the window', reg(first), reg(pending, null, 'not_submitted'), true],
    ['a course removed from the register', reg(first), { approvals: [] }, true],
  ];
  for (const [name, base, next, shouldFail] of history) {
    const errors = findChangedCecHistory(base, next, now);
    expect(`history: ${name} ${shouldFail ? 'fails' : 'passes'}`, errors.length > 0 === shouldFail, errors.join(' '));
  }
}

// The release check reads the register from the commit the live site reports.
{
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const read = (body) =>
    readLiveRegistry(root, 'data/seed/cec-approvals.json', async () => new Response(body));
  const live = await read(JSON.stringify({ build: { commit: head } }));
  expect('live: the register of the live commit is read', live?.registry.approvals.length > 0);
  expect('live: a page that is not JSON gives nothing', (await read('<html>')) === null);
  expect('live: a commit that is not a commit gives nothing', (await read('{"build":{"commit":"main"}}')) === null);
}

if (failed > 0) {
  console.error(`\n✖ CEC approvals validator self-test failed — ${failed} case(s).`);
  process.exit(1);
}
console.log(`✓ CEC approvals validator self-test passed (${cases.length} cases).`);
process.exit(0);
