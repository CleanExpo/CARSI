#!/usr/bin/env node
/**
 * CEC approvals registry validator (licence-critical) — `npm run check:cec`.
 *
 * Validates `data/seed/cec-approvals.json`, the single source of truth for IICRC CEC
 * hours. IICRC arithmetic (first-source, iicrc.org): 1 CEC = 1 educational/contact hour,
 * so approved hours must be whole numbers ≥ 1 and can never exceed the course's
 * educational hours. Fail-closed: a missing, unparseable or invalid registry fails the
 * build — an invalid registry could put an unapproved CEC claim on the public site.
 *
 * It ALSO enforces catalogue ↔ registry consistency: `resolveCatalogCecHours` treats an
 * explicit positive `cecHours` in courses-catalog.json as founder approval when the registry
 * has no entry, so the catalogue must never hold a positive (or coercible-to-positive) value
 * the registry has not approved. That keeps the registry the effective SSOT without changing
 * the resolver. The pure `validateCecApprovals` is unit-tested by check-cec-approvals.test.mjs.
 *
 * It ALSO compares every approval window with the register on main and, before a release, with the one
 * that is live, because learners' past credit is read from those windows (`findChangedCecHistory`).
 * It never works out for itself that an old approval did not count. When one has to be corrected,
 * Phill decides, and the decision is recorded in data/seed/cec-approval-decisions.json.
 *
 *   node scripts/check-cec-approvals.mjs   # CI + manual
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isCalendarDate, isCecHours, slugKey } from '../src/lib/seed/cec-windows.mjs';
import { isEntryPoint } from './lib/is-entry-point.mjs';

const VALID_STATUSES = ['approved', 'submitted', 'not_submitted'];

/**
 * What an earlier approval may record. Anything else, a slug or a status above all, means that a
 * whole entry was pasted in, perhaps another course's.
 */
const PERIOD_FIELDS = ['approvedHours', 'approvedAt', 'expiresAt', 'iicrcReference', 'evidence', 'note'];

/** A course length in hours. A number too big to be exact is a slip, and would allow any claim. */
const isCourseLength = (value) =>
  typeof value === 'number' && value > 0 && value <= Number.MAX_SAFE_INTEGER;

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Validate a parsed registry against a parsed catalogue. Pure (no I/O, no process.exit) so it
 * is unit-testable. Returns every problem found; the caller decides how to fail.
 */
export function validateCecApprovals(registry, catalog) {
  const errors = [];
  const fail = (msg) => errors.push(msg);

  if (typeof registry !== 'object' || registry === null || !Array.isArray(registry.approvals)) {
    fail('registry must be an object with an "approvals" array.');
    return { errors, approvedCount: 0 };
  }

  const courses = Array.isArray(catalog?.courses) ? catalog.courses : [];
  const catalogBySlug = new Map();
  courses.forEach((course, i) => {
    const slug = course?.slug;
    if (typeof slug !== 'string' || !slug || slug !== slugKey(slug)) {
      fail(`courses-catalog.json courses[${i}] needs a "slug" in lower case, without spaces around it.`);
    } else if (catalogBySlug.has(slug)) {
      // Two rows could give two lengths, and only one of them would be compared with the hours.
      fail(`courses-catalog.json lists the course "${slug}" twice.`);
    } else {
      catalogBySlug.set(slug, course);
    }
  });
  if (catalogBySlug.size === 0) {
    fail('courses catalog has no courses; cannot validate registry slugs.');
    return { errors, approvedCount: 0 };
  }

  /**
   * Every approval window: the earlier ones (`priorPeriods`) and, while approved, the current one.
   * Learners' credit is read from these, so an overlapping or unreadable window would change what a
   * finished course earned, and a current approval with no end date would advertise hours that
   * nobody who finishes is given.
   */
  const checkPeriods = (entry, label) => {
    const priorPeriods = entry.priorPeriods ?? [];
    if (!Array.isArray(priorPeriods)) {
      fail(`${label}: "priorPeriods" must be an array of earlier approvals, oldest first.`);
      return;
    }
    let previousEnd = Number.NEGATIVE_INFINITY;
    const checkWindow = (period, name) => {
      const dated = isCalendarDate(period?.approvedAt) && isCalendarDate(period?.expiresAt);
      const from = dated ? Date.parse(period.approvedAt) : Number.NaN;
      const to = dated ? Date.parse(period.expiresAt) : Number.NaN;
      if (!(from < to)) {
        fail(
          `${label}: ${name} must record "approvedAt" before "expiresAt", both real dates written YYYY-MM-DD.`
        );
        return;
      }
      if (from < previousEnd) {
        fail(`${label}: ${name} starts before the approval listed ahead of it ends.`);
      }
      previousEnd = to;
    };
    priorPeriods.forEach((period, n) => {
      const name = `priorPeriods[${n}]`;
      const extra = isRecord(period) ? Object.keys(period).filter((k) => !PERIOD_FIELDS.includes(k)) : [];
      if (extra.length > 0) {
        fail(
          `${label}: ${name} must hold only ${PERIOD_FIELDS.join(', ')}, not ${extra.join(', ')}. ` +
            'Copy those fields of this course\'s own approval, never a whole entry.'
        );
        return;
      }
      checkWindow(period, name);
      if (!isCecHours(period?.approvedHours)) {
        fail(`${label}: ${name} must record "approvedHours" as a whole number of 1 or more.`);
      }
      if (typeof period?.iicrcReference !== 'string' || !period.iicrcReference.trim()) {
        fail(`${label}: ${name} must record "iicrcReference".`);
      }
      if (typeof period?.evidence !== 'string' || !period.evidence.trim()) {
        fail(`${label}: ${name} must record "evidence" (where the approval proof lives).`);
      }
    });
    if (entry.status === 'approved') checkWindow(entry, 'the current approval');
  };

  const seen = new Set();
  registry.approvals.forEach((entry, i) => {
    const label = `approvals[${i}]${typeof entry?.slug === 'string' ? ` (${entry.slug})` : ''}`;

    if (!isRecord(entry)) {
      fail(`${label}: entry must be an object.`);
      return;
    }
    if (typeof entry.slug !== 'string' || !entry.slug.trim()) {
      fail(`${label}: missing "slug".`);
      return;
    }
    const slug = entry.slug.trim();
    if (entry.slug !== slugKey(entry.slug)) {
      fail(`${label}: "slug" must be in lower case, without spaces around it.`);
    }
    if (seen.has(slug.toLowerCase())) {
      fail(`${label}: duplicate entry for slug "${slug}".`);
    }
    seen.add(slug.toLowerCase());

    const course = catalogBySlug.get(slug);
    if (!course) {
      fail(`${label}: slug "${slug}" does not exist in data/seed/courses-catalog.json.`);
    }

    if (!VALID_STATUSES.includes(entry.status)) {
      fail(
        `${label}: status ${JSON.stringify(entry.status)} invalid — must be one of ${VALID_STATUSES.join(' | ')}.`
      );
      return;
    }

    checkPeriods(entry, label);

    if (entry.status === 'approved') {
      const hours = entry.approvedHours;
      if (typeof hours !== 'number' || !Number.isFinite(hours)) {
        fail(`${label}: approved entry must record numeric "approvedHours".`);
      } else {
        if (!Number.isSafeInteger(hours)) {
          fail(
            `${label}: approvedHours ${hours} is not a whole number — 1 CEC = 1 whole educational hour (iicrc.org).`
          );
        }
        if (hours < 1) {
          fail(`${label}: approvedHours ${hours} must be ≥ 1 for an approved course.`);
        }
        const eduHours = course?.durationHours;
        if (typeof eduHours === 'number' && !isCourseLength(eduHours)) {
          fail(`${label}: the course's "durationHours" (${eduHours}) is not a length a course can have.`);
        } else if (typeof eduHours === 'number' && hours > eduHours) {
          fail(
            `${label}: approvedHours ${hours} exceeds the course's educational hours (${eduHours}) — 1 CEC = 1 contact hour, so CECs can never exceed course hours.`
          );
        }
      }
      if (typeof entry.iicrcReference !== 'string' || !entry.iicrcReference.trim()) {
        fail(
          `${label}: approved entry must record "iicrcReference" (the IICRC approval reference).`
        );
      }
      if (typeof entry.evidence !== 'string' || !entry.evidence.trim()) {
        fail(`${label}: approved entry must record "evidence" (where the approval proof lives).`);
      }
    } else if (
      entry.approvedHours != null &&
      !(typeof entry.approvedHours === 'number' && entry.approvedHours === 0)
    ) {
      fail(
        `${label}: status "${entry.status}" must not carry approvedHours (${JSON.stringify(entry.approvedHours)}) — hours are recorded only on approval.`
      );
    }
  });

  // Catalogue ↔ registry consistency (licence-critical, GP-498). FAIL-CLOSED on the catalogue
  // `cecHours` field: it must be a number (0 = not approved). A coercible string such as "5"
  // would be parsed to a positive by resolveCatalogCecHours (parseFloat), so a non-number is a
  // hazard and is rejected. Every finite positive value MUST have an `approved` registry entry,
  // so an unapproved positive can never exist in the catalogue for the resolver to surface.
  const approvedHours = new Map(
    registry.approvals.filter((e) => e?.status === 'approved').map((e) => [slugKey(e.slug), e.approvedHours])
  );
  for (const course of courses) {
    const hours = course?.cecHours;
    if (hours == null) continue; // no CEC advertised — fine
    const slug = typeof course?.slug === 'string' ? course.slug.trim() : '';
    if (typeof hours !== 'number' || !Number.isFinite(hours)) {
      fail(
        `courses-catalog.json course "${slug || '(no slug)'}" has non-numeric cecHours ` +
          `${JSON.stringify(hours)} — cecHours must be a number (0 = not CEC-approved). Coercible ` +
          `values are a licence hazard (resolveCatalogCecHours would parseFloat them).`
      );
      continue;
    }
    if (hours < 0 || !Number.isInteger(hours)) {
      fail(`courses-catalog.json course "${slug}" has cecHours ${hours}, not a whole number of 0 or more.`);
      continue;
    }
    const approved = approvedHours.get(slugKey(slug));
    if (hours > 0 && slug && approvedHours.has(slugKey(slug)) && hours !== approved) {
      fail(
        `courses-catalog.json course "${slug}" advertises cecHours ${hours} but the approval on the ` +
          `register is for ${JSON.stringify(approved)}.`
      );
    } else if (hours > 0 && (!slug || !approvedHours.has(slugKey(slug)))) {
      fail(
        `courses-catalog.json course "${slug || '(no slug)'}" advertises cecHours ${hours} but has no ` +
          `approved registry entry — CEC hours require a founder-confirmed IICRC approval in ` +
          `cec-approvals.json. Set cecHours: 0 or add the registry approval.`
      );
    }
  }

  const approvedCount = registry.approvals.filter((e) => e && e.status === 'approved').length;
  return { errors, approvedCount };
}

/**
 * Every approval window on an entry, as recorded: earlier ones, then the current one if approved.
 * One the site cannot read gave nobody credit, so it is left out (cecCreditWindows).
 */
function recordedWindows(entry) {
  const prior = Array.isArray(entry?.priorPeriods) ? entry.priorPeriods : [];
  return [...prior, ...(entry?.status === 'approved' ? [entry] : [])].filter(
    (w) => isCecHours(w?.approvedHours) && isCalendarDate(w.approvedAt) && isCalendarDate(w.expiresAt)
  );
}

/** Course slug to its entry. Anything that is not a register gives an empty map. */
const bySlug = (registry) =>
  new Map(
    (Array.isArray(registry?.approvals) ? registry.approvals : [])
      .filter((e) => slugKey(e?.slug))
      .map((e) => [slugKey(e.slug), e])
  );

/** Two records of one approval: only its end may differ. */
const sameApproval = (a, b) =>
  a.approvedHours === b.approvedHours &&
  a.approvedAt === b.approvedAt &&
  a.iicrcReference === b.iicrcReference;

const windowText = (w) =>
  `${w.approvedHours} hour(s), ${w.approvedAt} to ${w.expiresAt}, reference "${w.iicrcReference}"`;

const DAY = 24 * 60 * 60 * 1000;

/** The day the founder's original list became the register. Nothing it holds starts later than 2025. */
const ORIGINAL_LIST_RECORDED = '2026-08-27';

/** How long a decision can be used. After that an old one could wave through a later mistake. */
const DECISION_DAYS = 14;

/**
 * The courses whose approvals are exactly what a recorded decision says they must be. A decision lists
 * every approval the course is to hold, so it excuses that one result and nothing else. New ones go at
 * the end of the list.
 */
export function decidedCourses(registry, file, now = new Date()) {
  const errors = [];
  const decided = new Set();
  const list = file?.decisions;
  if (!Array.isArray(list)) {
    return { decided, errors: ['cec-approval-decisions.json must hold a "decisions" list.'] };
  }
  const next = bySlug(registry);
  /** The last decision for each course. An earlier one was replaced by it, so it excuses nothing. */
  const latest = new Map();
  list.forEach((d, i) => {
    const text = (value) => typeof value === 'string' && value.trim() !== '';
    if (
      !isRecord(d) ||
      ![d.slug, d.decidedBy, d.reason].every(text) ||
      !isCalendarDate(d.decidedOn) ||
      !Array.isArray(d.approvals)
    ) {
      errors.push(
        `decisions[${i}] in cec-approval-decisions.json needs "slug", "decidedBy", "decidedOn" (YYYY-MM-DD), "reason" and an "approvals" list.`
      );
      return;
    }
    latest.set(slugKey(d.slug), d);
  });
  for (const [slug, d] of latest) {
    // Brisbane's day starts before the same day does in UTC.
    const age = now.getTime() - Date.parse(d.decidedOn);
    if (age < -DAY || age > DECISION_DAYS * DAY) continue;
    const windows = recordedWindows(next.get(slug));
    const same = (w, o) => isRecord(o) && sameApproval(w, o) && w.expiresAt === o.expiresAt;
    if (windows.length === d.approvals.length && windows.every((w, n) => same(w, d.approvals[n]))) {
      decided.add(slug);
    }
  }
  return { decided, errors };
}

const ASK_PHILL =
  ' If this is a correction, Phill decides what learners keep, and it is recorded in cec-approval-decisions.json.';

/**
 * What `registry` would change for learners who were served the register `past`. Certificates and
 * past credit are read from the approval windows, so every window `past` held must still be there
 * with the same hours, start and reference. A renewal typed over one, or a changed hour or reference,
 * silently changes what people earned.
 *
 * The one change allowed is closing a window early (credit withdrawn or put on hold): the same
 * window with an earlier end at least 24 hours away. An approval ends at 00:00 UTC on its end date,
 * so ending it "today" would take credit back from everyone who finished since that midnight.
 * Pure; returns one message per problem.
 */
export function findChangedCecHistory(past, registry, now = new Date(), decided = new Set()) {
  const errors = [];
  const earliestEnd = now.getTime() + DAY;
  const next = bySlug(registry);
  for (const [slug, entry] of bySlug(past)) {
    if (decided.has(slug)) continue;
    const windows = recordedWindows(next.get(slug));
    for (const old of recordedWindows(entry)) {
      const kept = windows.find((w) => sameApproval(w, old));
      const end = Date.parse(kept?.expiresAt);
      if (kept?.expiresAt === old.expiresAt) continue;
      if (kept && end < Date.parse(old.expiresAt) && end >= earliestEnd) continue;
      errors.push(
        `"${slug}": the approval of ${windowText(old)} is no longer on the register as recorded. ` +
          'Copy it into "priorPeriods" unchanged before setting new dates. To end an approval ' +
          'early, change only its expiresAt, to a date at least 24 hours away; allow a few days, ' +
          `because this is checked again when the change is released.${ASK_PHILL}`
      );
    }
  }
  return errors;
}

/**
 * Approvals none of the `known` registers hold for that course. Each one grants credit, so only the
 * ordinary case passes without a decision: one current approval, newer than every other, still
 * running, with a reference of its own and no more hours than the course is long.
 *
 * An earlier period is never ordinary. The approval it replaces was on the register first, so one
 * that is not would give credit to people who finished then and were told they had none.
 */
export function findUnprovenApprovals(known, registry, catalog, now = new Date(), decided = new Set()) {
  const courses = new Map(
    (Array.isArray(catalog?.courses) ? catalog.courses : []).map((c) => [slugKey(c?.slug), c])
  );
  const errors = [];
  for (const [slug, entry] of bySlug(registry)) {
    if (decided.has(slug)) continue;
    const old = known.flatMap((k) => recordedWindows(bySlug(k).get(slug)));
    const windows = recordedWindows(entry);
    for (const w of windows) {
      if (old.some((o) => sameApproval(o, w))) continue;
      const fail = (why) => errors.push(`"${slug}": the new approval of ${windowText(w)} ${why}${ASK_PHILL}`);
      if (w !== entry) {
        fail('is an earlier period that was never on the register as a current approval.');
        continue;
      }
      if (old.some((o) => Date.parse(o.approvedAt) > Date.parse(w.approvedAt))) {
        fail('is older than one already on record.');
      }
      if (w.approvedAt < ORIGINAL_LIST_RECORDED) {
        fail(`starts before ${ORIGINAL_LIST_RECORDED}, when the founder's list was recorded, and is not on it.`);
      }
      if (Date.parse(w.expiresAt) <= now.getTime()) fail('has already ended.');
      if (windows.some((o) => o !== w && slugKey(o.iicrcReference) === slugKey(w.iicrcReference))) {
        fail('uses the reference of another approval of this course. A new approval has its own.');
      }
      const duration = courses.get(slug)?.durationHours;
      if (!isCourseLength(duration)) {
        fail('cannot be checked: the course has no numeric "durationHours" in courses-catalog.json.');
      } else if (w.approvedHours > duration) {
        fail(`has more hours than the course is long (${duration}).`);
      }
    }
  }
  return errors;
}

/**
 * The register this change is measured against: the pull request's base branch in CI, `origin/main`
 * on a work machine, and the previous commit when the checkout is already the base (a push to
 * main). Returns null when git cannot supply one; the caller fails closed in CI.
 */
function readBaseRegistry(root, path) {
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const attempt = (fn) => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  const branch = process.env.GITHUB_BASE_REF || 'main';
  if (process.env.CI) {
    // CI checks out one commit. Fetch the base, and the parent for a push to the base itself.
    attempt(() =>
      git(
        'fetch',
        '--quiet',
        '--no-tags',
        '--depth=2',
        'origin',
        `+refs/heads/${branch}:refs/remotes/origin/${branch}`
      )
    );
  }
  const commit = (ref) =>
    attempt(() => git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`).trim());
  let base = commit(`origin/${branch}`);
  if (base && base === commit('HEAD')) base = commit(`${base}^`);
  if (!base) return null;
  const text = attempt(() => git('show', `${base}:${path}`));
  return text === null ? null : { ref: base.slice(0, 8), registry: JSON.parse(text) };
}

/** The register in the commit the live site says it is running, or null when that cannot be read. */
export async function readLiveRegistry(root, path, get = fetch) {
  try {
    const res = await get('https://carsi.com.au/api/health', {
      signal: AbortSignal.timeout(15_000),
    });
    const commit = (await res.json())?.build?.commit;
    if (!/^[a-f0-9]{40}$/.test(commit ?? '')) return null;
    const git = (...args) =>
      execFileSync('git', args, {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    try {
      git('cat-file', '-e', `${commit}^{commit}`);
    } catch {
      git('fetch', '--quiet', '--no-tags', '--depth=1', 'origin', commit);
    }
    return { ref: commit.slice(0, 8), registry: JSON.parse(git('show', `${commit}:${path}`)) };
  } catch {
    return null;
  }
}

/**
 * Approved entries whose IICRC approval lapses within `days` of `now`, or has already lapsed.
 * NON-BLOCKING: the caller prints these as warnings and does not fail. An expired approval is
 * still a valid registry record (public surfaces already stop showing its CEC hours via
 * `isCecApprovalCurrent`); the warning exists so renewal is submitted before the date.
 * Returns `{ slug, expiresAt, daysLeft }` sorted soonest first.
 */
export function findExpiringCecApprovals(registry, now = new Date(), days = 90) {
  const approvals = Array.isArray(registry?.approvals) ? registry.approvals : [];
  const horizon = now.getTime() + days * 24 * 60 * 60 * 1000;
  const out = [];
  for (const entry of approvals) {
    if (!entry || entry.status !== 'approved' || typeof entry.expiresAt !== 'string') continue;
    const expires = Date.parse(entry.expiresAt);
    if (!Number.isFinite(expires) || expires > horizon) continue;
    const daysLeft = Math.ceil((expires - now.getTime()) / (24 * 60 * 60 * 1000));
    out.push({ slug: entry.slug, expiresAt: entry.expiresAt, daysLeft });
  }
  return out.sort((a, b) => a.daysLeft - b.daysLeft);
}

/** One warning line per expiring approval; GitHub Actions renders `::warning::` as an annotation. */
export function formatExpiryWarning({ slug, expiresAt, daysLeft }) {
  const when =
    daysLeft <= 0 ? `EXPIRED on ${expiresAt}` : `expires ${expiresAt} (${daysLeft} days)`;
  return `::warning title=CEC approval expiring::${slug} — IICRC CEC approval ${when}. Submit the renewal (npx tsx scripts/generate-cec-submission.ts ${slug}).`;
}

// Run the validator only when invoked directly (not when imported by the self-test).
if (isEntryPoint(import.meta.url)) {
  const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
  const REGISTRY_PATH = join(ROOT, 'data', 'seed', 'cec-approvals.json');
  const CATALOG_PATH = join(ROOT, 'data', 'seed', 'courses-catalog.json');

  let registry;
  try {
    registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
  } catch (err) {
    console.error(`✖ check:cec — cannot read/parse ${REGISTRY_PATH}: ${err.message}`);
    console.error(
      'The CEC approvals registry is the SSOT for CEC hours; a broken registry is a release blocker.'
    );
    process.exit(1);
  }

  let catalog;
  try {
    catalog = JSON.parse(readFileSync(CATALOG_PATH, 'utf8'));
  } catch (err) {
    console.error(`✖ check:cec — cannot read/parse ${CATALOG_PATH}: ${err.message}`);
    process.exit(1);
  }

  const { errors, approvedCount } = validateCecApprovals(registry, catalog);

  if (registry?.approvals?.length === 0) {
    errors.push('the register has no entries, so there was nothing to check.');
  }

  const now = new Date();
  let decisions = null;
  try {
    decisions = JSON.parse(readFileSync(join(ROOT, 'data/seed/cec-approval-decisions.json'), 'utf8'));
  } catch {
    // Said below: a file that cannot be read excuses nothing.
  }
  const { decided, errors: decisionErrors } = decidedCourses(registry, decisions, now);
  errors.push(...decisionErrors);

  const base = readBaseRegistry(ROOT, 'data/seed/cec-approvals.json');
  const known = [];
  if (base) {
    known.push(base.registry);
  } else if (process.env.CI) {
    errors.push('cannot read the register on the base branch, so past approvals are unchecked.');
  } else {
    console.warn(
      '⚠ No base branch to compare with: past approvals were NOT checked. CI checks them.'
    );
  }

  // Before a release, compare with what learners see now as well. If an earlier release failed, the
  // parent commit may already hold a change that never went live, and an end date that was days
  // away when it was written may have passed.
  if (process.env.GITHUB_EVENT_NAME === 'push' && process.env.GITHUB_REF === 'refs/heads/main') {
    const live = await readLiveRegistry(ROOT, 'data/seed/cec-approvals.json');
    if (live) {
      known.push(live.registry);
      console.log(`Compared with the register live now (${live.ref}).`);
    } else {
      // Not a failure: a site that is down must still be able to receive the release that fixes it.
      console.log(
        '::warning title=CEC live register not compared::The live site did not report a readable commit, so past approvals were compared with the parent commit only.'
      );
    }
  }
  if (known.length > 0) {
    const changed = known.flatMap((past) => findChangedCecHistory(past, registry, now, decided));
    errors.push(...new Set(changed), ...findUnprovenApprovals(known, registry, catalog, now, decided));
    const differs = [...decided].filter((slug) => {
      const only = { approvals: [bySlug(registry).get(slug)].filter(Boolean) };
      const was = known.map((k) => ({ approvals: [bySlug(k).get(slug)].filter(Boolean) }));
      return was.some((k) => findChangedCecHistory(k, only, now).length > 0) ||
        findUnprovenApprovals(was, only, catalog, now).length > 0;
    });
    for (const slug of differs) {
      console.log(
        `::warning title=CEC approval corrected by decision::"${slug}" is allowed only because cec-approval-decisions.json records it. Check that Phill made that decision.`
      );
    }
  }

  if (errors.length > 0) {
    console.error(`\n✖ CEC approvals registry check failed — ${errors.length} issue(s)\n`);
    console.error(errors.map((e) => `  ${e}`).join('\n'));
    console.error(
      '\nThe registry (data/seed/cec-approvals.json) is the SSOT for IICRC CEC hours. Only the founder' +
        '\nadds approvals, after per-course IICRC confirmation (see scripts/generate-cec-submission.ts).\n'
    );
    process.exit(1);
  }

  // Non-blocking: approvals lapsing within 90 days are warned about, never failed on.
  const expiring = findExpiringCecApprovals(registry);
  for (const item of expiring) console.log(formatExpiryWarning(item));
  if (expiring.length > 0) {
    console.log(
      `⚠ ${expiring.length} CEC approval(s) expire within 90 days or have expired (warning only).`
    );
  }

  const total = registry.approvals.length;
  console.log(
    `✓ CEC approvals registry valid — ${total} entr${total === 1 ? 'y' : 'ies'} (${approvedCount} approved)` +
      (base ? `; every past approval matches ${base.ref}, or was changed in a way that is allowed.` : '.')
  );
  process.exit(0);
}
