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
 * It ALSO compares every approval window with every register learners may have been served, because
 * their past credit is read from those windows (`checkCecHistory`).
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
import { isCalendarDate, isCecHours, slugKey } from '../src/lib/seed/cec-windows.mjs';
import {
  lookBackFrom,
  readReleaseRecord,
  registerAt,
  registerVersions,
  registersOnMain,
  releasesOnDigitalOcean,
  releasesOnGitHub,
} from './lib/cec-release-record.mjs';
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

/**
 * The end learners are given now for this approval: the first of the `current` registers that holds
 * it, live first and then the newest that was served. Undefined when none does. A build that is still
 * on its way is never one of them: what it holds is protected, but nobody has been given it yet.
 */
const endNow = (current, slug, window) =>
  current
    .flatMap((r) => recordedWindows(bySlug(r).get(slug)))
    .find((w) => sameApproval(w, window))?.expiresAt;

/**
 * What `registry` would change for learners who were served the register `past`. Certificates and
 * past credit are read from the approval windows, so every window `past` held must still be there
 * with the same hours, start and reference. Its end may only:
 * - stay as it is, or stay as learners are given it now (`current`): that changes nothing; or
 * - come forward, to a date at least 24 hours away. An approval ends at 00:00 UTC on its end date,
 *   so ending it "today" would take credit back from everyone who finished since that midnight.
 * An end later than one learners were served would give back credit they have been refused.
 *
 * `pending`: this register's build is still on its way. It may be live in a moment, so "what learners
 * are given now" excuses nothing against it: wait until that build has finished.
 * Pure; returns one message per problem.
 */
export function findChangedCecHistory(past, registry, now = new Date(), current = [], pending = false) {
  const errors = [];
  const earliestEnd = now.getTime() + 24 * 60 * 60 * 1000;
  const next = bySlug(registry);
  for (const [slug, entry] of bySlug(past)) {
    const before = recordedWindows(entry);
    const windows = recordedWindows(next.get(slug));
    // A new approval joins at the end (an earlier period that joins there needs its own proof, see
    // findUnprovenApprovals). One added in front of the first moves the boundary that
    // certificates from before the register rely on (`before-register` in resolveCourseCredit); one
    // added in a gap gives credit to people who finished then and were told they had none.
    // A course with nothing on record yet is being approved for the first time.
    const newest = Math.max(...before.map((w) => Date.parse(w.approvedAt)));
    const added = windows.filter(
      (w) => !before.some((o) => sameApproval(o, w)) && !endNow(current, slug, w)
    );
    if (before.length > 0 && added.some((w) => Date.parse(w.approvedAt) < newest)) {
      errors.push(
        `"${slug}": an approval older than one already on record was added. It would change what ` +
          'certificates say for people who finished before or between the recorded approvals. ' +
          'Phill decides what those learners get before anything like this is recorded.'
      );
    }
    for (const old of before) {
      const kept = windows.find((w) => sameApproval(w, old));
      const end = Date.parse(kept?.expiresAt);
      const given = pending ? old.expiresAt : endNow(current, slug, old);
      const unchanged = [old.expiresAt, given].includes(kept?.expiresAt);
      if (kept && (unchanged || (end < Date.parse(old.expiresAt) && end >= earliestEnd))) continue;
      errors.push(
        `"${slug}": the approval of ${windowText(old)} is no longer on the register as recorded. ` +
          'Copy it into "priorPeriods" unchanged before setting new dates. To end an approval ' +
          'early, change only its expiresAt, to a date at least 24 hours away; allow a few days, ' +
          'because this is checked again when the change is released.'
      );
    }
  }
  return errors;
}

/**
 * Courses where `registry` ends an approval `past` held early AND adds another one. If that release
 * failed, the early end could no longer be moved without overlapping the new approval, and no
 * correction would be accepted. The early end has to be what learners are given now (`current`)
 * before a new approval joins it.
 */
export function findHoldWithNewApproval(past, registry, current = []) {
  const before = bySlug(past);
  const errors = [];
  for (const [slug, entry] of bySlug(registry)) {
    const old = recordedWindows(before.get(slug));
    const windows = recordedWindows(entry);
    const endedEarly = windows.some(
      (w) =>
        w.expiresAt !== endNow(current, slug, w) &&
        old.some((o) => sameApproval(o, w) && Date.parse(w.expiresAt) < Date.parse(o.expiresAt))
    );
    const added = (w) => !old.some((o) => sameApproval(o, w)) && !endNow(current, slug, w);
    if (endedEarly && windows.some(added)) {
      errors.push(
        `"${slug}": this ends one approval early and adds another. Release the early end on ` +
          'its own, confirm it is live, then add the new approval.'
      );
    }
  }
  return errors;
}

/** The day the founder's original list became the register. Nothing it holds starts later than 2025. */
const ORIGINAL_LIST_RECORDED = '2026-08-27';

/**
 * Approvals on the register that none of the `known` registers hold for that course. `known` is
 * what learners have been given, not what main has held: an approval whose release failed was never
 * settled, and may not excuse a corrected version of itself from these checks. `untold` is what main
 * has held and nobody can say was live; it answers only whether the course was approved before.
 * Each one grants credit, so each needs its own proof: evidence, a reference no other approval of
 * the course uses (two rows under one reference are one approval made longer), and hours the course
 * is long enough for.
 */
export function findUnprovenApprovals(registry, catalog, known, untold = []) {
  const courses = new Map(
    (Array.isArray(catalog?.courses) ? catalog.courses : []).map((c) => [slugKey(c?.slug), c])
  );
  const errors = [];
  for (const [slug, entry] of bySlug(registry)) {
    const old = known.flatMap((k) => recordedWindows(bySlug(k).get(slug)));
    const everApproved = [...known, ...untold].some((k) => recordedWindows(bySlug(k).get(slug)).length > 0);
    const windows = recordedWindows(entry);
    for (const w of windows) {
      if (old.some((o) => sameApproval(o, w))) continue;
      const fail = (why) => errors.push(`"${entry.slug}": the new approval of ${windowText(w)} ${why}`);
      const earlier = w !== entry;
      if (!everApproved && entry.status !== 'approved') {
        fail('is an earlier period of a course that has never been approved.');
      }
      if (old.length === 0 && w.approvedAt < ORIGINAL_LIST_RECORDED) {
        fail(
          `starts before ${ORIGINAL_LIST_RECORDED}, when the founder's list was recorded, and is not ` +
            'on that list. Check its start date.'
        );
      }
      if (earlier && (typeof w.evidence !== 'string' || !w.evidence.trim())) {
        fail('must record its own "evidence" (where the approval proof lives).');
      }
      // The IICRC approves courses in batches under one reference, so two courses can rightly share
      // one. An earlier period nobody has seen on this course is different: it looks like a paste.
      const owner = earlier
        ? [registry, ...known]
            .flatMap((r) => [...bySlug(r)])
            .find(([other, e]) => other !== slug && recordedWindows(e).some((o) => sameApproval(o, w)))
        : null;
      if (owner) {
        fail(
          `is the approval recorded for "${owner[0]}". If the IICRC approved both courses, record it ` +
            'as the current approval first and release that.'
        );
      } else if (earlier && old.length > 0 && !untold.some((k) => recordedWindows(bySlug(k).get(slug)).some((o) => sameApproval(o, w)))) {
        // People who finished then were told they had no credit. A current approval is different: the
        // IICRC's letter always arrives after its start date, so one may be recorded late.
        fail(
          'is an earlier period that no release we can see has ever given learners. Phill decides what ' +
            'people who finished then get before it is recorded.'
        );
      }
      const reference = slugKey(w.iicrcReference);
      if (windows.some((o) => o !== w && slugKey(o.iicrcReference) === reference)) {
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

/** The courses whose approvals differ between two registers, sorted. */
export function changedApprovals(a, b) {
  const text = (registry, slug) =>
    recordedWindows(bySlug(registry).get(slug))
      .map((w) => `${windowText(w)}, evidence ${JSON.stringify(w.evidence)}`)
      .join('; ');
  const slugs = new Set([...bySlug(a).keys(), ...bySlug(b).keys()]);
  return [...slugs].filter((slug) => text(a, slug) !== text(b, slug)).sort();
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

/** The founder's list of 27/08/2026, kept unchanged. Null when missing, which excuses nothing. */
function foundersList(root) {
  try {
    return JSON.parse(readFileSync(join(root, 'config/fixtures/cec-approvals-2026-08-27.json'), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Compares the register with every register learners may have been served, by one pair of rules.
 *
 * "Live" alone is not enough: after a rollback it is an older build, without a hold or an approval
 * that learners were already given. Nor is main: a build started by hand may have served a register
 * main never held, and a release from main may have failed. So the register is first compared with
 * everything main has ever held, as if all of it had been served, and with everything the record of
 * releases says was served or may have been. Only when that finds a problem is the same record used
 * to leave out what never was.
 *
 * Nothing here sets a problem aside for any other reason. No record, or one that cannot be read or
 * is too short, proves nothing, so the change is refused, even when it matches the live register:
 * after a rollback that register can lack an approval learners were given. The way back from a bad
 * release is to roll back the code and keep the register.
 *
 * `summary` says what was found, for the line printed when nothing is wrong.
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
  const notes = [];
  let main;
  try {
    main = registersOnMain(root, path, Boolean(env.CI));
  } catch {
    const problem = 'cannot read the register on main, so past approvals are unchecked.';
    if (env.CI) return { errors: [problem], notes, summary: '' };
    return { errors: [], notes: [`⚠ ${problem} CI checks them.`], summary: 'past approvals unchecked' };
  }
  const { head, base, versions } = main;
  const broken = versions.filter((v) => !Array.isArray(v.registry?.approvals)).map((v) => v.commit.slice(0, 8));
  if (broken.length > 0) {
    notes.push(
      `::warning title=CEC register once unreadable::Main held a register that could not be read at ${broken.join(', ')}. It was skipped, because the site could not have read it either.`
    );
  }
  const record = env.CEC_RELEASE_RECORD ? (readReleaseRecord(env.CEC_RELEASE_RECORD) ?? {}) : null;
  /** DigitalOcean's list, which also says what is live. Null when there is none we can read. */
  let listed = null;
  let noRecord = null;
  if (askLive && record) {
    try {
      listed = releasesOnDigitalOcean(record);
    } catch (err) {
      noRecord = err;
    }
  }
  // The list was read after `record.live`. When they differ, live changed in between: the list is right.
  const live = askLive
    ? await readLiveRegistry(root, path, get, listed?.active ?? record?.live)
    : null;
  if (live) {
    notes.push(`Compared with the register live now (${live.ref}).`);
  } else if (askLive) {
    notes.push(
      '::warning title=CEC live register not compared::The live site did not report a readable commit, so the register was compared with everything main has held.'
    );
  }

  /** The record of releases, or why there is none. Each release is given the register it ran. */
  let releases = listed ?? { rows: [], reaches: () => false };
  if (askLive && !record) {
    try {
      releases = await releasesOnGitHub({
        since: lookBackFrom(Math.min(now.getTime(), ...versions.map((v) => v.at))),
        get,
        token: env.GH_TOKEN,
        now: now.getTime(),
        versionsOf: (commits) => registerVersions(root, path, commits),
        versions,
      });
    } catch (err) {
      noRecord = err;
    }
  }
  const wasServed = releases.rows.filter((row) => ['live', 'pending', 'maybe'].includes(row.fate));
  let versionOf;
  try {
    versionOf = registerVersions(root, path, wasServed.map((row) => row.commit));
  } catch {
    const problem = 'git could not read the registers that were served, so past approvals are unchecked. Run this again.';
    return { errors: [problem], notes, summary: '' };
  }
  const contents = new Map();
  const ran = [];
  for (const row of wasServed) {
    const version = versionOf.get(row.commit);
    if (version && !contents.has(version)) {
      try {
        contents.set(version, { registry: registerAt(root, path, row.commit) });
      } catch {
        // git knows this version and could not read it, so what learners were given is unknown.
        const problem = `the register served by ${row.commit.slice(0, 8)} could not be read, so past approvals are unchecked. Run this again.`;
        return { errors: [problem], notes, summary: '' };
      }
    }
    // Nothing `held` means that the commit itself cannot be read.
    ran.push({ ...row, held: version === null ? { registry: null } : contents.get(version) });
  }
  const registersOf = (rows) => rows.map((row) => row.held?.registry).filter(Boolean);
  // `given` is what learners have been given, live first. `served` adds what they may be given yet.
  const given = [
    live?.registry ?? (askLive ? null : base.registry),
    ...registersOf(ran.filter((row) => row.fate === 'live')),
  ].filter(Boolean);
  const served = [...given, ...registersOf(ran)];

  const pending = new Set(registersOf(ran.filter((row) => row.fate === 'pending')));
  const judge = (past) => [
    ...findChangedCecHistory(past, registry, now, given, pending.has(past)),
    ...findHoldWithNewApproval(past, registry, given),
  ];
  const unique = (past) => [...new Set([...new Set(past)].flatMap(judge))];
  const doubtful = versions.filter((v) => judge(v.registry).length > 0);
  let errors = unique([...served, ...versions.map((v) => v.registry)]);
  let leftOut = 0;
  const unread = new Set(ran.filter((row) => !row.held).map((row) => row.commit ?? 'one with no commit'));
  const tooShort = askLive && !noRecord && !releases.reaches(lookBackFrom(Math.min(...versions.map((v) => v.at))));
  if (noRecord || unread.size > 0 || tooShort) {
    const why = noRecord
      ? noRecord.message.split('\n')[0]
      : unread.size > 0
        ? `it names ${unread.size} release(s) we cannot read`
        : 'it does not go back to the first register';
    notes.push(
      `::warning title=CEC release record not compared::A build started by hand from outside main could not be ruled out: ${why}.`
    );
  }
  if (errors.length > 0 && !askLive) {
    notes.push(
      'The live site was not asked. If this corrects a change that never went live, run it again with --live, or let the pull request check it.'
    );
  } else if (errors.length > 0) {
    try {
      const since = lookBackFrom(Math.min(now.getTime(), ...doubtful.map((v) => v.at)));
      if (noRecord) throw noRecord;
      if (!releases.reaches(since)) {
        throw new Error("DigitalOcean's list of deployments does not go back far enough");
      }
      const recent = ran.filter((row) => row.at >= since);
      if (recent.some((row) => !row.commit)) {
        throw new Error('the record lists a release without saying which commit it ran');
      }
      if (recent.some((row) => !row.held)) {
        throw new Error('the record lists a release whose register cannot be read');
      }
      errors = unique(served);
      const kept = new Set(served.map((r) => JSON.stringify(r)));
      leftOut = doubtful.filter((v) => !kept.has(JSON.stringify(v.registry))).length;
      const unsettled = releases.rows.filter((row) => row.fate === 'unsettled' && row.at >= since);
      if (unsettled.length > 0) {
        notes.push(
          `::warning title=CEC release record incomplete::${unsettled.length} release(s) since then failed, and GitHub cannot say whether they were live. The release job reads DigitalOcean's own record and decides.`
        );
      }
    } catch (err) {
      const why = `it cannot be shown which registers were live (${err.message.split('\n')[0]})`;
      errors = errors.map((e) => `${e} Every register main has held was compared, because ${why}.`);
    }
  }
  // A window that was changed also looks like a new one, so these wait until the old ones are right.
  if (errors.length === 0) {
    // An approval on main that nobody can show was live or failed is not called "never approved", but
    // it still needs its proof. One the record shows was never live is not excused at all.
    const untold = versions.filter(
      (v) => v.commit !== head && (!askLive || noRecord || !releases.reaches(lookBackFrom(v.at)))
    );
    errors = findUnprovenApprovals(
      registry,
      catalog,
      [...given, foundersList(root)].filter(Boolean),
      untold.map((v) => v.registry)
    );
  }
  const changed = changedApprovals(base.registry, registry);
  const summary =
    (changed.length === 0
      ? `every approval is the same as on main (${base.ref})`
      : `${changed.length} course(s) differ from main (${base.ref}) in a way that is allowed: ${changed.join(', ')}`) +
    (leftOut > 0
      ? `; ${leftOut} version(s) main has held were left out, because the record does not show them live`
      : '');
  return { errors, notes, summary };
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
  let summary = '';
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
    summary = history.summary;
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
      (summary ? `; ${summary}.` : '.')
  );
  process.exit(0);
}
