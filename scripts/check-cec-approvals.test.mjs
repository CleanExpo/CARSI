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
  checkCecHistory,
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
  ['a current approval ending on a day that does not exist fails', renewed(undefined, { expiresAt: '2029-02-30' }), courses(2), [WINDOW('the current approval')]],
  ['a current approval ending in a year with no day fails', renewed(undefined, { expiresAt: '2029' }), courses(2), [WINDOW('the current approval')]],
  ['a current approval starting at a time with no zone fails', renewed(undefined, { approvedAt: '2026-01-01T09:00:00' }), courses(2), [WINDOW('the current approval')]],
  ['a renewal with no end date fails', renewed([PRIOR], { expiresAt: null }), courses(2), [WINDOW('the current approval')]],
  ['earlier windows out of order fail', renewed([PRIOR, { ...PRIOR, approvedAt: '2020-01-01', expiresAt: '2023-01-01' }]), courses(2), [OVERLAP('priorPeriods\\[1\\]')]],
  ['an earlier window with part hours fails', renewed([{ ...PRIOR, approvedHours: 1.5 }]), courses(2), [/priorPeriods\[0\] must record "approvedHours" as a whole number/]],
  ['an earlier window with no hours fails', renewed([{ ...PRIOR, approvedHours: 0 }]), courses(2), [/priorPeriods\[0\] must record "approvedHours" as a whole number/]],
  ['an earlier window with no reference fails', renewed([{ ...PRIOR, iicrcReference: ' ' }]), courses(2), [/priorPeriods\[0\] must record "iicrcReference"/]],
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

// The comparison with the base must hold on its own, not lean on the later one with the live site.
{
  const now = new Date('2026-12-29T03:00:00Z');
  const older = { approvedHours: 1, approvedAt: '2021-01-18', expiresAt: '2024-01-18', iicrcReference: 'R0' };
  const real = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18', iicrcReference: 'R1' };
  const held = (list) => ({ approvals: [{ slug: 'course-x', status: 'not_submitted', approvedHours: null, priorPeriods: list }] });
  const live = { approvals: [{ slug: 'course-x', status: 'approved', ...real, priorPeriods: [older] }] };
  const base = held([older, { ...real, expiresAt: '2026-12-29' }]);
  const errors = (end) => findChangedCecHistory(base, held([older, { ...real, expiresAt: end }]), now, live).length;
  expect('unreleased hold: moved within the real approval passes', errors('2027-01-02') === 0);
  expect('unreleased hold: moved past the real end fails', errors('2027-02-01') > 0);
  expect('unreleased hold: moved to under a day away fails', errors('2026-12-30') > 0);

  // A later approval on the live site says nothing about when an earlier one ended.
  const renewed = (end) => ({ approvals: [{ ...live.approvals[0], priorPeriods: [{ ...older, expiresAt: end }] }] });
  expect(
    'an ended approval cannot be stretched because a newer one is live',
    findChangedCecHistory(renewed('2023-06-01'), renewed('2027-01-10'), now, renewed('2023-06-01')).length > 0
  );
}

// A credit hold whose release failed, end to end: a real repository, a real base commit, and the
// live site still reporting the commit from before the hold.
{
  const path = 'data/seed/cec-approvals.json';
  const window = { approvedHours: 1, approvedAt: '2024-01-18', expiresAt: '2027-01-18', iicrcReference: 'R1' };
  const active = { approvals: [{ slug: 'course-x', status: 'approved', ...window }] };
  const hold = (expiresAt, changes = {}) => ({
    approvals: [
      { slug: 'course-x', status: 'not_submitted', approvedHours: null, priorPeriods: [{ ...window, expiresAt, ...changes }] },
    ],
  });
  const dir = mkdtempSync(join(tmpdir(), 'cec-history-'));
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const origin = join(dir, 'origin');
  const work = join(dir, 'work');
  git(dir, 'init', '--quiet', '--initial-branch=main', origin);
  const commit = (register, repo = origin) => {
    mkdirSync(join(repo, 'data/seed'), { recursive: true });
    writeFileSync(join(repo, path), JSON.stringify(register));
    git(repo, 'add', '-A');
    git(repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--quiet', '--allow-empty', '-m', 'x');
    return git(repo, 'rev-parse', 'HEAD');
  };
  const before = commit(active);
  git(dir, 'clone', '--quiet', origin, work);
  const day = (date) => new Date(`${date}T03:00:00Z`);
  const run = async (registry, date, liveCommit) => {
    git(work, 'fetch', '--quiet', 'origin');
    const { errors } = await checkCecHistory({
      root: work,
      path,
      registry,
      now: day(date),
      env: { CI: 'true' },
      get: async () => new Response(liveCommit ? JSON.stringify({ build: { commit: liveCommit } }) : 'down'),
    });
    return errors;
  };
  /** The end date of every approval reported as changed, in order: the base's first, then live's. */
  const same = (errors, ends) =>
    errors.length === ends.length &&
    errors.every((e, i) => e.includes(`to ${ends[i]}, reference "R1" is no longer on the register`));
  // Each check is run as a pull request (the base is main) and as the push that releases it.
  const both = async (name, registry, date, liveCommit, refused) => {
    git(work, 'checkout', '--quiet', '--detach', 'origin/main');
    commit(registry, work);
    const asPullRequest = await run(registry, date, liveCommit);
    expect(`hold: ${name}, pull request ${refused.length ? 'fails' : 'passes'}`, same(asPullRequest, refused), asPullRequest.join(' ') || 'nothing refused');
    const tip = git(origin, 'rev-parse', 'HEAD');
    commit(registry);
    git(work, 'fetch', '--quiet', 'origin');
    git(work, 'checkout', '--quiet', '--detach', 'origin/main');
    const asPush = await run(registry, date, liveCommit);
    expect(`hold: ${name}, release ${refused.length ? 'fails' : 'passes'}`, same(asPush, refused), asPush.join(' ') || 'nothing refused');
    git(origin, 'reset', '--quiet', '--hard', tip);
    git(work, 'fetch', '--quiet', 'origin');
  };

  await both('the first release', hold('2026-12-29'), '2026-12-26', before, []);

  // It is merged, and that release fails, so the live site still runs `before`.
  const held = commit(hold('2026-12-29'));
  await both('an unrelated change while the date is still ahead', hold('2026-12-29'), '2026-12-27', before, []);
  await both('an unrelated change after the date has passed', hold('2026-12-29'), '2026-12-29', before, ['2027-01-18']);
  await both('the date moved forward after it passed', hold('2027-01-02'), '2026-12-29', before, []);
  await both('the date moved forward before it passed', hold('2027-01-02'), '2026-12-27', before, []);
  await both('the hold taken back', active, '2026-12-29', before, []);
  await both('the date moved, but under a day away', hold('2026-12-30'), '2026-12-29', before, ['2026-12-29', '2027-01-18']);
  await both('the date moved past the real end', hold('2027-02-01'), '2026-12-29', before, ['2026-12-29', '2027-01-18']);
  await both('the date moved and the hours changed', hold('2027-01-02', { approvedHours: 2 }), '2026-12-29', before, ['2026-12-29', '2027-01-18']);
  await both('the date moved and the reference changed', hold('2027-01-02', { iicrcReference: 'R9' }), '2026-12-29', before, ['2026-12-29', '2027-01-18']);
  await both('the date moved and the start changed', hold('2027-01-02', { approvedAt: '2024-02-18' }), '2026-12-29', before, ['2026-12-29', '2027-01-18']);
  await both('the date moved while the live site cannot be read', hold('2027-01-02'), '2026-12-29', null, ['2026-12-29']);

  // The same changes once the hold is live: it really ended, so it stays ended.
  await both('an unrelated change after the hold went live', hold('2026-12-29'), '2026-12-30', held, []);
  await both('a live hold moved later', hold('2027-01-02'), '2026-12-29', held, ['2026-12-29']);
  await both('a live hold taken back', active, '2026-12-29', held, ['2026-12-29']);

  // The corrected hold also fails to release, and is corrected again.
  commit(hold('2027-01-02'));
  await both('a second correction after a second failed release', hold('2027-01-06'), '2027-01-02', before, []);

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
