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
 * It ALSO compares every approval window with the version on the base branch, because learners'
 * past credit is read from those windows (`findChangedCecHistory`).
 *
 *   node scripts/check-cec-approvals.mjs      # CI + manual
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isEntryPoint } from './lib/is-entry-point.mjs';

/**
 * "YYYY-MM-DD" and a real day. A time without a zone means a different moment on each machine, and
 * 30 February silently becomes 2 March; either would move the end of an approval.
 */
function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value);
}

const VALID_STATUSES = ['approved', 'submitted', 'not_submitted'];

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
  const catalogBySlug = new Map(courses.map((c) => [c.slug, c]));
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
      const from = Date.parse(period?.approvedAt);
      const to = Date.parse(period?.expiresAt);
      if (!isCalendarDate(period?.approvedAt) || !isCalendarDate(period?.expiresAt) || from >= to) {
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
      checkWindow(period, name);
      if (!Number.isInteger(period?.approvedHours) || period.approvedHours < 1) {
        fail(`${label}: ${name} must record "approvedHours" as a whole number of 1 or more.`);
      }
      if (typeof period?.iicrcReference !== 'string' || !period.iicrcReference.trim()) {
        fail(`${label}: ${name} must record "iicrcReference".`);
      }
    });
    if (entry.status === 'approved') checkWindow(entry, 'the current approval');
  };

  const seen = new Set();
  registry.approvals.forEach((entry, i) => {
    const label = `approvals[${i}]${entry?.slug ? ` (${entry.slug})` : ''}`;

    if (typeof entry !== 'object' || entry === null) {
      fail(`${label}: entry must be an object.`);
      return;
    }
    if (typeof entry.slug !== 'string' || !entry.slug.trim()) {
      fail(`${label}: missing "slug".`);
      return;
    }
    const slug = entry.slug.trim();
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
        `${label}: status "${entry.status}" invalid — must be one of ${VALID_STATUSES.join(' | ')}.`
      );
      return;
    }

    checkPeriods(entry, label);

    if (entry.status === 'approved') {
      const hours = entry.approvedHours;
      if (typeof hours !== 'number' || !Number.isFinite(hours)) {
        fail(`${label}: approved entry must record numeric "approvedHours".`);
      } else {
        if (!Number.isInteger(hours)) {
          fail(
            `${label}: approvedHours ${hours} is fractional — 1 CEC = 1 whole educational hour (iicrc.org).`
          );
        }
        if (hours < 1) {
          fail(`${label}: approvedHours ${hours} must be ≥ 1 for an approved course.`);
        }
        const eduHours = course?.durationHours;
        if (typeof eduHours === 'number' && Number.isFinite(eduHours) && hours > eduHours) {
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
        `${label}: status "${entry.status}" must not carry approvedHours (${entry.approvedHours}) — hours are recorded only on approval.`
      );
    }
  });

  // Catalogue ↔ registry consistency (licence-critical, GP-498). FAIL-CLOSED on the catalogue
  // `cecHours` field: it must be a number (0 = not approved). A coercible string such as "5"
  // would be parsed to a positive by resolveCatalogCecHours (parseFloat), so a non-number is a
  // hazard and is rejected. Every finite positive value MUST have an `approved` registry entry,
  // so an unapproved positive can never exist in the catalogue for the resolver to surface.
  const approvedSlugs = new Set(
    registry.approvals
      .filter((e) => e && e.status === 'approved' && typeof e.slug === 'string')
      .map((e) => e.slug.trim().toLowerCase())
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
    if (hours > 0 && (!slug || !approvedSlugs.has(slug.toLowerCase()))) {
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

/** Every approval window on an entry, as recorded: earlier ones, then the current one if approved. */
function recordedWindows(entry) {
  const prior = Array.isArray(entry?.priorPeriods) ? entry.priorPeriods : [];
  return entry?.status === 'approved' ? [...prior, entry] : prior;
}

const windowText = (w) =>
  `${w.approvedHours} hour(s), ${w.approvedAt} to ${w.expiresAt}, reference "${w.iicrcReference}"`;

/**
 * Approval windows on the base register that the new register no longer records exactly: same
 * course, hours, start, end and reference. Learners' past credit is read from these windows, so a
 * renewal typed over one, or a changed hour or reference, silently changes what people earned.
 * Recording a renewal means copying the old window into `priorPeriods` first, every time.
 *
 * The one change allowed is closing a window early (credit withdrawn or put on hold): the same
 * window with an earlier end at least 24 hours away. An approval ends at 00:00 UTC on its end date,
 * so ending it "today" would take credit back from everyone who finished since that midnight. The
 * day also covers the time the change takes to go live. This runs again on the merged commit, before
 * the live site is updated, so a change that waited too long to be merged is refused there.
 *
 * An early end that was merged but whose release failed is not history yet: the live site still
 * gives credit up to the original end. Pass the live register as `liveRegistry` and that early end
 * may be moved, to at least 24 hours away and never past the end the live site still honours, or
 * taken back altogether. Once an early end is live, nothing here lets it be moved later.
 * Pure; returns one message per problem.
 */
export function findChangedCecHistory(
  baseRegistry,
  registry,
  now = new Date(),
  liveRegistry = null
) {
  const errors = [];
  const norm = (slug) =>
    String(slug ?? '')
      .trim()
      .toLowerCase();
  const earliestEnd = now.getTime() + 24 * 60 * 60 * 1000;
  const bySlug = (list) => new Map((list?.approvals ?? []).map((e) => [norm(e?.slug), e]));
  const current = bySlug(registry);
  const live = bySlug(liveRegistry);
  const sameApproval = (a, b) =>
    a.approvedHours === b.approvedHours &&
    a.approvedAt === b.approvedAt &&
    a.iicrcReference === b.iicrcReference;
  /** `to` is `from` unchanged, or `from` closed early with enough notice. */
  const keptOrClosedEarly = (from, to) => {
    if (to.expiresAt === from.expiresAt) return true;
    const end = Date.parse(to.expiresAt);
    return end < Date.parse(from.expiresAt) && end >= earliestEnd;
  };

  for (const baseEntry of baseRegistry?.approvals ?? []) {
    const windows = recordedWindows(current.get(norm(baseEntry?.slug)));
    const liveWindows = recordedWindows(live.get(norm(baseEntry?.slug)));
    // Certificates from before the first recorded approval keep its hours (`before-register` in
    // resolveCourseCredit). An older approval added in front moves that boundary and changes them.
    const starts = (list) => list.map((w) => Date.parse(w.approvedAt)).filter(Number.isFinite);
    const recordedStarts = starts(recordedWindows(baseEntry));
    // A course with nothing on record yet is being approved for the first time.
    if (
      recordedStarts.length > 0 &&
      starts(windows).some((from) => from < Math.min(...recordedStarts))
    ) {
      errors.push(
        `"${baseEntry.slug}": an approval older than the first one on record was added. Certificates ` +
          'from before the first approval keep its hours, so this would change what they say. ' +
          'Change resolveCourseCredit to protect them before recording it.'
      );
    }
    for (const old of recordedWindows(baseEntry)) {
      // What the live site still honours, when the base holds an early end that never reached it.
      const unreleased = liveWindows.find(
        (l) => sameApproval(l, old) && Date.parse(l.expiresAt) > Date.parse(old.expiresAt)
      );
      const kept = windows.some(
        (w) =>
          sameApproval(w, old) &&
          (keptOrClosedEarly(old, w) || (unreleased && keptOrClosedEarly(unreleased, w)))
      );
      if (!kept) {
        errors.push(
          `"${baseEntry.slug}": the approval of ${windowText(old)} is no longer on the register as ` +
            'recorded. Copy it into "priorPeriods" unchanged before setting new dates. To end an ' +
            'approval early, change only its expiresAt, to a date at least 24 hours away; allow a ' +
            'few days, because this is checked again when the change is released. If an early end was ' +
            'merged but never went live, move it forward the same way.'
        );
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
function readBaseRegistry(root, path, env) {
  const git = (...args) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const attempt = (fn) => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  const branch = env.GITHUB_BASE_REF || 'main';
  if (env.CI) {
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
 * Compares the register with the one it replaces and, in CI, with the one learners see now.
 *
 * The live register matters when a release has failed: the parent commit may already hold a change
 * that never went live, and an end date that was days away when it was written may have passed. It
 * is read on pull requests too, so a correction can be checked before it is merged and nobody finds
 * out only after merging that a release will be refused.
 */
export async function checkCecHistory({
  root,
  path,
  registry,
  now = new Date(),
  env = process.env,
  get = fetch,
}) {
  const errors = [];
  const notes = [];
  const base = readBaseRegistry(root, path, env);
  const live = env.CI ? await readLiveRegistry(root, path, get) : null;
  if (base) {
    errors.push(...findChangedCecHistory(base.registry, registry, now, live?.registry));
  } else if (env.CI) {
    errors.push('cannot read the register on the base branch, so past approvals are unchecked.');
  } else {
    notes.push('⚠ No base branch to compare with: past approvals were NOT checked. CI checks them.');
  }
  if (live) {
    const changed = findChangedCecHistory(live.registry, registry, now);
    errors.push(...changed.filter((e) => !errors.includes(e)));
    notes.push(`Compared with the register live now (${live.ref}).`);
  } else if (env.CI) {
    // Not a failure: a site that is down must still be able to receive the release that fixes it.
    notes.push(
      '::warning title=CEC live register not compared::The live site did not report a readable commit, so past approvals were compared with the base commit only.'
    );
  }
  return { errors, notes, baseRef: base?.ref ?? null };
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
  const history = await checkCecHistory({
    root: ROOT,
    path: 'data/seed/cec-approvals.json',
    registry,
  });
  errors.push(...history.errors);
  for (const note of history.notes) console.log(note);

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
      (history.baseRef ? `; every past approval matches ${history.baseRef}.` : '.')
  );
  process.exit(0);
}
