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
 *   node scripts/check-cec-approvals.mjs          # CI + manual
 *   node scripts/check-cec-approvals.mjs --live   # manual, also comparing with the live site
 *
 * The release job runs it once more, on the commit being released, just before anything is sent to
 * DigitalOcean (.github/workflows/deploy-production.yml): a pass from an hour or a week ago says
 * nothing about today's date or about what went live since.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  gitIn,
  lookBackFrom,
  readReleaseRecord,
  registerAt,
  registersOnMain,
  servedByDigitalOcean,
  servedByGitHub,
} from './lib/cec-release-record.mjs';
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
    if (hours < 0 || !Number.isInteger(hours)) {
      fail(`courses-catalog.json course "${slug}" has cecHours ${hours}, not a whole number of 0 or more.`);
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
  const prior = (Array.isArray(entry?.priorPeriods) ? entry.priorPeriods : []).filter(Boolean);
  return entry?.status === 'approved' ? [...prior, entry] : prior;
}

const norm = (slug) =>
  String(slug ?? '')
    .trim()
    .toLowerCase();
/** Course slug to its entry. Anything that is not a register gives an empty map. */
const bySlug = (registry) =>
  new Map(
    (Array.isArray(registry?.approvals) ? registry.approvals : []).map((e) => [norm(e?.slug), e])
  );
/** Two records of one approval: only its end may differ. */
const sameApproval = (a, b) =>
  a.approvedHours === b.approvedHours &&
  a.approvedAt === b.approvedAt &&
  a.iicrcReference === b.iicrcReference;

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
 * Pass the register live now as `liveRegistry`. Restoring exactly the end date live now is always
 * allowed, with no notice, because it changes nothing for anyone. When the base holds an early end
 * and live still honours a later one, the end may also be moved to any date at least 24 hours away
 * and no later than live's; `checkCecHistory` then asks for proof that the early end never went live.
 * Pure; returns one message per problem.
 */
export function findChangedCecHistory(
  baseRegistry,
  registry,
  now = new Date(),
  liveRegistry = null
) {
  const errors = [];
  const earliestEnd = now.getTime() + 24 * 60 * 60 * 1000;
  const current = bySlug(registry);
  const live = bySlug(liveRegistry);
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
      const liveNow = liveWindows.find((l) => sameApproval(l, old));
      const kept = windows.some(
        (w) =>
          sameApproval(w, old) &&
          (w.expiresAt === liveNow?.expiresAt ||
            keptOrClosedEarly(old, w) ||
            (liveNow && keptOrClosedEarly(liveNow, w)))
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
 * Courses where one change ends an approval early AND adds another approval. If that release failed,
 * the old end could no longer be moved without overlapping the new approval, and no correction would
 * be accepted. The early end has to be live first. `previous` is the register live now.
 */
export function findHoldWithNewApproval(previous, registry) {
  const before = bySlug(previous);
  const errors = [];
  for (const [slug, entry] of bySlug(registry)) {
    const old = recordedWindows(before.get(slug));
    const windows = recordedWindows(entry);
    const endedEarly = windows.some((w) =>
      old.some((o) => sameApproval(o, w) && Date.parse(w.expiresAt) < Date.parse(o.expiresAt))
    );
    if (endedEarly && windows.some((w) => !old.some((o) => sameApproval(o, w)))) {
      errors.push(
        `"${entry.slug}": this ends one approval early and adds another. Release the early end on ` +
          'its own, confirm it is live, then add the new approval.'
      );
    }
  }
  return errors;
}

/** Certificates from before a first approval older than this keep its hours (course-cec-hours.ts). */
const ORIGINAL_LIST_RECORDED = '2026-08-27';

/**
 * Approvals on the register that none of the `known` registers (main and live) hold for that course.
 * Each one grants credit, so each needs its own proof: evidence, a reference no other approval of
 * the course uses (two rows under one reference are one approval made longer), and hours the course
 * is long enough for.
 */
export function findUnprovenApprovals(registry, catalog, known) {
  const courses = new Map((catalog?.courses ?? []).map((c) => [norm(c?.slug), c]));
  const errors = [];
  for (const [slug, entry] of bySlug(registry)) {
    const old = known.flatMap((k) => recordedWindows(bySlug(k).get(slug)));
    const windows = recordedWindows(entry);
    for (const w of windows) {
      if (old.some((o) => sameApproval(o, w))) continue;
      const fail = (why) => errors.push(`"${entry.slug}": the new approval of ${windowText(w)} ${why}`);
      const earlier = w !== entry;
      if (old.length === 0 && entry.status !== 'approved') {
        fail('is an earlier period of a course that has never been approved.');
      }
      if (old.length === 0 && w.approvedAt < ORIGINAL_LIST_RECORDED) {
        fail(
          `starts before ${ORIGINAL_LIST_RECORDED}, so certificates from before it would gain its ` +
            'hours. Change resolveCourseCredit to prevent that before recording it.'
        );
      }
      if (earlier && (typeof w.evidence !== 'string' || !w.evidence.trim())) {
        fail('must record its own "evidence" (where the approval proof lives).');
      }
      const reference = norm(w.iicrcReference);
      if (windows.some((o) => o !== w && norm(o.iicrcReference) === reference)) {
        fail('uses the reference of another approval of this course. A new approval has its own.');
      }
      const duration = courses.get(slug)?.durationHours;
      if (typeof duration !== 'number' || !Number.isFinite(duration)) {
        fail('cannot be checked: the course has no numeric "durationHours" in courses-catalog.json.');
      } else if (w.approvedHours > duration) {
        fail(`has more hours than the course is long (${duration}).`);
      }
    }
  }
  return errors;
}

/**
 * End dates that are later than one main has held before, where learners may already have been served
 * the earlier one. Returns errors and notes. Only an end date that is not the live one is looked at:
 * what is live already changes nothing when it is released again.
 */
async function checkLaterEnds({ root, path, registry, live, record, env, get }) {
  const errors = [];
  const notes = [];
  const liveBySlug = bySlug(live);
  const moved = [...bySlug(registry)].flatMap(([slug, entry]) =>
    recordedWindows(entry)
      .filter((w) =>
        recordedWindows(liveBySlug.get(slug)).some(
          (l) => sameApproval(l, w) && l.expiresAt !== w.expiresAt
        )
      )
      .map((w) => ({ slug, w }))
  );
  if (moved.length === 0) return { errors, notes };
  const shorterIn = (past, { slug, w }) =>
    recordedWindows(bySlug(past).get(slug)).some(
      (p) => sameApproval(p, w) && Date.parse(p.expiresAt) < Date.parse(w.expiresAt)
    );
  const refuse = (item, why) =>
    errors.push(
      `"${item.slug}": the approval of ${windowText(item.w)} had an earlier end on main, and ${why}. ` +
        'Credit already refused to learners must not come back by moving a date. Restore the end ' +
        'date that is live now, or stop and have a person work out what learners were given.'
    );

  let later = moved;
  try {
    const past = registersOnMain(root, path);
    later = moved.filter((item) => past.some((p) => shorterIn(p.registry, item)));
    if (later.length === 0) return { errors, notes };
    const first = Math.min(
      ...past.filter((p) => later.some((item) => shorterIn(p.registry, item))).map((p) => p.at)
    );
    const { commits, unsettled } = env.CEC_RELEASE_RECORD
      ? servedByDigitalOcean(record, lookBackFrom(first))
      : await servedByGitHub(lookBackFrom(first), get, env.GH_TOKEN);
    const served = commits.map((commit) => ({ commit, registry: registerAt(root, path, commit) }));
    for (const item of later) {
      const hit = served.find((s) => shorterIn(s.registry, item));
      if (hit) refuse(item, `that earlier end was live (${hit.commit.slice(0, 8)})`);
    }
    if (unsettled.length > 0) {
      notes.push(
        `::warning title=CEC end date moved later::${unsettled.length} release(s) since then failed, and GitHub cannot say whether they were live. The release job reads DigitalOcean's own record and decides.`
      );
    }
  } catch (err) {
    errors.length = 0;
    for (const item of later) refuse(item, `it cannot be shown that it never went live (${err.message.split('\n')[0]})`);
  }
  return { errors, notes };
}

/**
 * The register this change is measured against: the pull request's base branch in CI, `origin/main`
 * on a work machine, and the previous commit when the checkout is already the base (a push to
 * main). Returns null when git cannot supply one; the caller fails closed in CI.
 */
function readBaseRegistry(root, path, env) {
  const git = gitIn(root);
  const attempt = (fn) => {
    try {
      return fn();
    } catch {
      return null;
    }
  };
  const branch = env.GITHUB_BASE_REF || 'main';
  if (env.CI) {
    // CI checks out one commit. Fetch the base, and the parent for a push to the base itself. A
    // checkout that already holds the whole history (the release job's) must not be cut short.
    const shallow = attempt(() => git('rev-parse', '--is-shallow-repository').trim()) === 'true';
    attempt(() =>
      git(
        'fetch',
        '--quiet',
        '--no-tags',
        ...(shallow ? ['--depth=2'] : []),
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

/**
 * The register in the commit that is live, or null when that cannot be read. The release job names
 * the commit (`known`, from DigitalOcean); everywhere else the live site is asked.
 */
export async function readLiveRegistry(root, path, get = fetch, known = null) {
  try {
    let commit = known;
    if (!commit) {
      const res = await get('https://carsi.com.au/api/health', {
        signal: AbortSignal.timeout(15_000),
      });
      commit = (await res.json())?.build?.commit;
    }
    if (typeof commit !== 'string' || !/^[a-f0-9]{40}$/.test(commit)) return null;
    const registry = registerAt(root, path, commit);
    return Array.isArray(registry?.approvals) ? { ref: commit.slice(0, 8), registry } : null;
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
  catalog,
  now = new Date(),
  env = process.env,
  get = fetch,
  askLive,
}) {
  const errors = [];
  const notes = [];
  const base = readBaseRegistry(root, path, env);
  const record = env.CEC_RELEASE_RECORD ? readReleaseRecord(env.CEC_RELEASE_RECORD) : null;
  const live = askLive ? await readLiveRegistry(root, path, get, record?.live) : null;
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
  } else if (askLive) {
    // Not a failure: a site that is down must still be able to receive the release that fixes it.
    notes.push(
      '::warning title=CEC live register not compared::The live site did not report a readable commit, so past approvals were compared with the base commit only.'
    );
  }
  if (!askLive && errors.length > 0) {
    notes.push(
      'The live site was not asked. If this corrects a change that never went live, run it again with --live, or let the pull request check it.'
    );
  }
  const previous = live ?? base;
  if (previous) errors.push(...findHoldWithNewApproval(previous.registry, registry));
  // A window that was changed also looks like a new one, so these wait until the old ones are right.
  if (errors.length === 0 && base) {
    const known = [base, live].filter(Boolean).map((r) => r.registry);
    errors.push(...findUnprovenApprovals(registry, catalog, known));
  }
  if (errors.length === 0 && live) {
    const later = await checkLaterEnds({ root, path, registry, live: live.registry, record, env, get });
    errors.push(...later.errors);
    notes.push(...later.notes);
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
  let baseRef = null;
  if (errors.length === 0) {
    const history = await checkCecHistory({
      root: ROOT,
      path: 'data/seed/cec-approvals.json',
      registry,
      catalog,
      askLive: Boolean(process.env.CI) || process.argv.includes('--live'),
    });
    errors.push(...history.errors);
    for (const note of history.notes) console.log(note);
    baseRef = history.baseRef;
  } else {
    console.log('Past approvals are compared once the problems below are fixed.');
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
      (baseRef ? `; every past approval matches ${baseRef}.` : '.')
  );
  process.exit(0);
}
