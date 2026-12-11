#!/usr/bin/env node
/**
 * Licence guard for the LIVE catalogue — the surface every repo-scanning guard is blind to.
 *
 * Measured 2026-08-18: the sitemap lists 80 live courses; `data/seed/courses-catalog.json`
 * holds 37; only 24 appear in both. So 56 live courses — 70% — have no repo representation at
 * all, and `check-iicrc-terminology` / `check-iicrc-compliance` scan repo paths. Their ceiling
 * is 24 of 80. Three live course TITLES carry "(ASD-aligned)", "(CCT-aligned)" and
 * "(FSRT-aligned)" — banned by the CARSI designation rule — and all three are in the 56, so no
 * amount of tightening the repo guards can ever reach them. This one reads production instead.
 *
 * Two traps this guard is built around, both measured on the real site:
 *
 * 1. THE ROUTE SOFT-404s. `/courses/<nonsense>` returns HTTP **200** with
 *    `<title>Course Not Found | CARSI</title>`. Status is useless for existence; invented slugs
 *    look identical to real ones. Existence is decided on the title, never the status code.
 * 2. A NETWORK GUARD CAN PASS BY REACHING NOTHING. Zero courses checked is an ERROR, not a
 *    clean run — a guard whose green means "I fetched nothing" is the failure this repo has
 *    already shipped once, in a guard whose CLI check was always false.
 *
 * Usage:
 *   node scripts/check-live-catalogue.mjs                 # audit the live site
 *   node scripts/check-live-catalogue.mjs --json          # machine-readable
 *   CARSI_SITE=https://staging.example node scripts/...   # point elsewhere
 *
 * Exit 0 = clean and non-vacuous. Exit 1 = violations found. Exit 2 = could not audit
 * (network/sitemap failure) — deliberately NOT 0, because "I could not look" must never read
 * as "nothing is wrong".
 */
import { readFileSync } from 'node:fs';
import { isEntryPoint } from './lib/is-entry-point.mjs';

import { IICRC_CODES, IICRC_ORDINARY_WORD_CODES } from './iicrc-codes.mjs';

const SITE = (process.env.CARSI_SITE || 'https://www.carsi.com.au').replace(/\/$/, '');

/**
 * IICRC Registered-Training-School discipline designations. CLAUDE.md (founder 2026-07-10, MUST):
 * CARSI courses are NEVER branded with these acronyms and NEVER described as "[discipline]-aligned".
 * OCT and RRT are included because `public/llms.txt` shipped both while the acronym rule listed
 * neither — the banned set in prose was wider than the set any guard enforced.
 */
export const BANNED_ACRONYMS = IICRC_CODES; // the shared list: data/iicrc-codes.json

/**
 * Acronyms that collide with an ordinary lowercase word or abbreviation. `OCT` is the
 * designation for Odour Control Technician; "oct" is also how October is abbreviated.
 *
 * TITLES: matched case-SENSITIVELY, so the designation must be written as the designation.
 * Case is the disambiguator, and it works — "OCT" fires, "oct 2026" does not.
 * SLUGS: skipped entirely. A slug carries no case signal (they are lowercase by convention),
 * so there is nothing to disambiguate with, and matching produced a false positive on
 * `seasonal-cleaning-oct-2026`.
 *
 * Every other banned acronym is matched case-insensitively in titles and always in slugs.
 * This set is a deliberate licence-risk trade-off: keep it as small as the evidence demands,
 * and record why each member is here.
 */
/**
 * IICRC-approved CEC classes, slug -> lowercased title, from the registry that gates every CEC
 * claim (data/seed/cec-approvals.json). Used ONLY to exempt the IICRC's own class wording from
 * the designation-NAME rule; it exempts nothing from the acronym or "-aligned" rules.
 */
const APPROVED_CLASS_TITLES = new Map(
  JSON.parse(readFileSync(new URL('../data/seed/cec-approvals.json', import.meta.url), 'utf8'))
    .approvals.filter((a) => typeof a.slug === 'string' && typeof a.title === 'string')
    .map((a) => [a.slug.toLowerCase(), a.title.toLowerCase().replace(/\s*[&/+]\s*/g, ' and ')]),
);

// The codes data/iicrc-codes.json marks with an "ordinaryWord" (OCT: October; BMI, CPT, RCT, RFI,
// SCI, MRS: see the file), each with its reason recorded there.
export const AMBIGUOUS_ACRONYMS = IICRC_ORDINARY_WORD_CODES;

/**
 * The IICRC discipline designations written out in full. Every rule above keys on the ACRONYM,
 * so `Water Restoration Technician | CARSI` — the designation spelled out, with no acronym
 * anywhere — passed clean through eight rounds of review. That is the plainest possible form
 * of the thing CLAUDE.md bans: branding a CARSI course with an IICRC discipline designation.
 *
 * Matched as whole phrases, case-insensitively, on the folded title and the hyphenated slug.
 * Deliberately NOT including bare topic words ("water damage", "structural drying"), which are
 * ordinary subject matter CARSI must be free to teach and name.
 */
export const DESIGNATION_PHRASES = {
  WRT: ['water damage restoration technician', 'water restoration technician'],
  // The discipline name alone is the designation for these two: "Applied Structural Drying —
  // Core Concepts" was a live title (06/10/2026) that no phrase here could see, because every
  // entry required the trailing "technician". Exact IICRC-approved CEC class titles that use the
  // name (cec-approvals.json) are exempted by value in scanCourse, never by shape.
  ASD: ['applied structural drying technician', 'applied structural drying'],
  AMRT: ['applied microbial remediation technician', 'applied microbial remediation'],
  FSRT: ['fire and smoke restoration technician'],
  CCT: ['carpet cleaning technician'],
  // TCST is Trauma and Crime Scene Technician. An earlier revision of this map guessed
  // "tile stone and concrete cleaning technician" from memory with no licensed source, and
  // independent review caught it. Both are listed: the wrong one costs nothing to keep, and
  // dropping it silently would hide that the map was once wrong.
  TCST: ['trauma and crime scene technician', 'tile stone and concrete cleaning technician'],
  OCT: ['odour control technician', 'odor control technician'],
  RRT: ['carpet repair and reinstallation technician'],
};

/**
 * AUDIENCE USAGE IS NOT BRANDING — but classifying it must never SUPPRESS a match.
 *
 * Earlier revisions dropped the hit when this returned true. Independent review then found, in
 * three consecutive rounds, that the decision rested on hand-written English word lists: a
 * course noun missing from the list (`Webinar for …`, `Seminar for …`, `Lesson for …`) hid a
 * real violation, while a modifier the list did not expect (`for Every …`, `for New …`) raised
 * a false one. Every round produced another missing word. That is a ratchet, not a fix.
 *
 * So the classification no longer suppresses anything. A designation match is ALWAYS reported;
 * this function only decides whether it counts as BRANDING (drives exit 1) or is listed as an
 * audience NOTE for a human to judge. A word missing from the list now costs a line of noise
 * in a report, not a hidden licence breach — the failure mode is the safe one.
 */
const COURSE_NOUNS =
  /^(a|an|the)?[\s-]*(course|courses|programme|programmes|program|programs|training|certification|qualification|class|classes|workshop|workshops|module|modules|webinar|webinars|seminar|seminars|lesson|lessons|unit|units|masterclass|bootcamp|intensive)$/i;

function isAudienceUsage(haystack, phrase, index) {
  const before = haystack.slice(0, index);
  // Any 0-2 modifier words are allowed after "for": "for the", "for every", "for new",
  // "for all trainee". A closed article list read "for Every <designation>" as branding.
  const m = before.match(/(^|[\s-])for([\s-]+[a-z]+){0,2}[\s-]+$/);
  if (!m) return false;
  const subject = before.slice(0, m.index).replace(/[-\s]+/g, ' ').trim();
  if (!subject) return false;
  // WHOLE-subject match only. Testing the last word too meant `PPE Training for …` and
  // `Respiratory Protection Module for …` were read as branding: a real subject that merely
  // ends in a course noun is still a real subject.
  return !COURSE_NOUNS.test(subject);
}

/**
 * Industry phrases that legitimately produce a banned acronym's letters. `RRT` is the IICRC
 * Carpet Repair and Reinstallation Technician designation, but "Rapid Response Team (RRT)" is
 * ordinary Australian storm-response wording and case cannot tell them apart.
 *
 * Whitelisted as EXACT PHRASES rather than by a general "acronym is defined by the preceding
 * words" rule, deliberately: a general rule would also suppress `Water Restoration Technician
 * (WRT)`, which IS the designation spelled out and IS banned as course branding. Each entry
 * here is a specific claim that this phrase is not IICRC branding — keep the list short and
 * justify every addition.
 */
const BENIGN_EXPANSIONS = {
  RRT: ['rapid response team'],
  // Correlated Colour Temperature is the lighting measure used when specifying inspection
  // lamps — genuine restoration subject matter, and nothing to do with Carpet Cleaning
  // Technician. Both spellings, because source copy is not always Australian even though
  // CARSI's published copy must be.
  CCT: ['correlated colour temperature', 'correlated color temperature'],
};

/**
 * Blank out a benign expansion AND the acronym mention that belongs to it, returning the copy
 * with everything else intact.
 *
 * This replaces an earlier `hasBenignExpansion() -> continue`, which skipped the acronym across
 * BOTH surfaces for the whole course. Independent review found the hole and it reproduced:
 * `Rapid Response Team (RRT) and Restoration RRT Certification` returned `[]` — the whitelisted
 * phrase silenced a genuine brand use of the same acronym later in the same title. Masking only
 * the benign occurrence keeps the false positive suppressed (which is why the whitelist exists)
 * without granting the rest of the string an exemption it never earned.
 */
function maskBenignExpansion(a, fTitle, fSlug) {
  const phrases = BENIGN_EXPANSIONS[a];
  if (!phrases) return [fTitle, fSlug];
  // Normalise "&" to "and" before phrase matching. `Trauma & Crime Scene Technician` escaped
  // while the "and" spelling was caught; enumerating both variants per designation is the kind
  // of list that silently goes stale, so normalise once instead.
  let t = fTitle.replace(/\s*[&/+]\s*/g, ' and ');
  let present = false;
  for (const ph of phrases) {
    const phRe = ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
    if (new RegExp(phRe, 'i').test(t) || fSlug.includes(ph.replace(/ /g, '-'))) present = true;
    // The phrase, plus the acronym that immediately annotates it — parenthesised or bare, on
    // EITHER side — so `Correlated Colour Temperature (CCT)` and `CCT Correlated Colour
    // Temperature` are both neutralised, while a second, unattached `(CCT)` elsewhere in the
    // title still reaches the rules below. Review round 3 caught the leading form: masking only
    // a trailing acronym made `RRT Rapid Response Team` a false positive.
    t = t.replace(
      new RegExp(`(?:\\(\\s*${a}\\s*\\)|\\b${a}\\b)?\\s*${phRe}(?:\\s*\\(\\s*${a}\\s*\\)|\\s+${a}\\b)?`, 'gi'),
      ' ',
    );
  }
  // The SLUG keeps cross-surface trust, but NOT unconditionally. `cct-lighting` under a
  // Correlated Colour Temperature title is one legitimate course; `cct-carpet-cleaning` under
  // the same title is branding, and review round 3 found the earlier blanket exemption passed
  // it silently. The separator: a slug that also carries the designation's OWN domain words is
  // not describing the benign topic. `null` means "do not apply the slug rule for this acronym".
  if (!present) return [t, fSlug];
  const domainWords = (DESIGNATION_PHRASES[a] || [])
    .flatMap((ph) => ph.split(' '))
    .filter((w) => w.length > 3 && w !== 'and' && w !== 'technician');
  const slugCarriesDesignation = domainWords.some((w) => fSlug.includes(w));
  return [t, slugCarriesDesignation ? fSlug : null];
}

/**
 * Cyrillic / Greek / digit lookalikes for the ASCII letters used by BANNED_ACRONYMS
 * (A C D F M O R S T W). `Water Damage WΡT Essentials` — Greek capital rho U+03A1 — read as
 * clean until this existed. Scoped deliberately to those letters rather than a general
 * confusables table: a narrow map is auditable, and nothing else in this guard needs one.
 *
 * DIGITS ARE DELIBERATELY EXCLUDED. Mapping 0->O and 5->S corrupted the metric and electrical
 * text that CARSI's Australian-production standard requires on nearly every course — `50 m²
 * @ 230 V` folded to `SO m2 @ 23O V` — and opened a false-positive path where `0ct` becomes
 * `OCT`. Digits are not a plausible staff-authored lookalike; metric units are everywhere.
 */
/**
 * Latin small-capital and related phonetic letters, U+1D00-U+1D2B. NFKC does NOT fold these,
 * so `ᴡRT` (U+1D21) read as clean. Mapped as a BLOCK rather than one character at a time:
 * enumerating single lookalikes as each is reported is an infinite ratchet, and a block is
 * both bounded and auditable.
 */
const SMALL_CAPS = {
  '\u1D00': 'A', '\u1D01': 'A', '\u1D03': 'B', '\u1D04': 'C', '\u1D05': 'D',
  '\u1D07': 'E', '\u1D0A': 'J', '\u1D0B': 'K', '\u1D0C': 'L', '\u1D0D': 'M',
  '\u1D0E': 'N', '\u1D0F': 'O', '\u1D18': 'P', '\u1D19': 'R', '\u1D1A': 'R',
  '\u1D1B': 'T', '\u1D1C': 'U', '\u1D20': 'V', '\u1D21': 'W', '\u1D22': 'Z',
};

const HOMOGLYPHS = {
  ...SMALL_CAPS,
  '\u0410': 'A', '\u0391': 'A',              // Cyrillic А, Greek Α
  '\u0421': 'C', '\u03F9': 'C',              // Cyrillic С, Greek Ϲ
  '\u041C': 'M', '\u039C': 'M',              // Cyrillic М, Greek Μ
  '\u041E': 'O', '\u039F': 'O',              // Cyrillic О, Greek Ο
  '\u0420': 'R', '\u03A1': 'R',              // Cyrillic Р, Greek Ρ
  '\u0405': 'S',                              // Cyrillic Ѕ
  '\u0422': 'T', '\u03A4': 'T',              // Cyrillic Т, Greek Τ
  '\u051C': 'W',                              // Cyrillic Ԝ
  '\u0414': 'D', '\u03DC': 'F',              // Cyrillic Д, Greek Ϝ
};

/**
 * Fold a string to a comparable ASCII form: NFKC first (handles fullwidth and compatibility
 * forms), then the lookalike map. Matching runs against the folded text while the ORIGINAL is
 * always what gets reported, so an operator sees the real title, not a normalised one.
 */
/**
 * Characters a browser renders as nothing at all. Independent review (gpt-5.5-high,
 * 2026-08-19) planted `W<ZWJ>RT` in a title: it displays as WRT to every reader, NFKC leaves
 * the joiner in place, and the acronym rule saw a string that was not WRT.
 *
 * The set is the RUNTIME'S, not one written out by hand. A hand-listed class shipped first and
 * the next review round immediately found two it missed — U+034F COMBINING GRAPHEME JOINER and
 * U+061C ARABIC LETTER MARK. Enumerating invisibles by hand is the same losing ratchet as
 * enumerating English course nouns: every round finds one more. `Default_Ignorable_Code_Point`
 * is maintained by Unicode and updated with Node.
 *
 * Stripped BEFORE normalising, so a designation cannot be smuggled through in pieces.
 */
const INVISIBLES = /\p{Default_Ignorable_Code_Point}/gu;

export function fold(text) {
  return (text || '')
    .replace(INVISIBLES, '')
    .normalize('NFKC')
    .split('')
    .map((ch) => HOMOGLYPHS[ch] ?? HOMOGLYPHS[ch.toUpperCase()] ?? ch)
    .join('');
}

const NOT_FOUND_MARKER = 'Course Not Found';

/**
 * Exported so the test can prove every rule FIRES without a banned phrase existing on the live
 * site. A guard whose non-vacuity is only ever demonstrated by hand is one refactor away from
 * being decorative — which is exactly how `check-iicrc-terminology` spent an unknown period
 * exiting 0 on every input.
 */
export function scanCourse({ slug, title }) {
  const hits = [];
  // Match against folded text; report the originals untouched.
  const fTitle = fold(title);
  const fSlug = fold(slug).toLowerCase();
  for (const a of BANNED_ACRONYMS) {
    // A whitelisted industry phrase is not IICRC branding, so the phrase and the acronym that
    // annotates it are masked out — `Rapid Response Team (RRT) Mobilisation` at
    // `rapid-response-team-rrt-mobilisation` is one course and stays clean. The rest of the
    // copy is still scanned: masking, not skipping, is what stops a benign phrase granting the
    // whole title an exemption.
    const [aTitle, aSlug] = maskBenignExpansion(a, fTitle, fSlug);
    // Title: whole-word only, so "Restoration" never trips on "ASD" and a topic name that
    // merely contains the letters is not a violation. Case-insensitive except for the
    // ambiguous set above — a case-sensitive rule let `wrt` and `WrT` through in titles.
    // `s` / `'s` accepted: "WRTs Essentials" is the same branding claim as "WRT Essentials",
    // and a human writing a course title reaches for the plural without thinking about it.
    const titleFlags = AMBIGUOUS_ACRONYMS.has(a) ? '' : 'i';
    if (new RegExp(`\\b${a}(?:'?s)?\\b`, titleFlags).test(aTitle)) hits.push({ rule: 'title-acronym', detail: a });
    // Slug: any hyphen-delimited SEGMENT, not just the leading one, and case-insensitively.
    // Leading-only let `water-damage-wrt-essentials` through; case-sensitive matching then let
    // `water-damage-WRT-essentials` through, because URLs may carry uppercase. Segment-bounded,
    // so a slug merely containing the letters mid-word stays clean.
    //
    // The TITLE rule above stays case-SENSITIVE on purpose: these are acronyms, and lowercasing
    // it would make the banned token `OCT` match the ordinary month abbreviation "oct" in prose.
    // No `i` flag: fSlug is already lowercased above, so the flag would be unreachable — a
    // mutation run proved no test could tell it apart from its absence. The lowercasing is the
    // load-bearing part, because fold() emits uppercase ASCII for lookalike characters.
    //
    // Ambiguous acronyms are skipped for SLUGS. A title has case to disambiguate ("OCT" the
    // designation vs "oct" the month); a slug does not, because slugs are lowercase by
    // convention. Without this, `seasonal-cleaning-oct-2026` was reported as a licence
    // violation. A guard that cries wolf on a legitimate October course is worse than one that
    // misses a slug — staff stop believing it. The title rule still catches the designation
    // written as a designation, and check-iicrc-compliance remains the backstop.
    //
    // `'?s?` accepts the possessive slug form as well as the plural: `wrt's-water-damage`
    // passed while the commit claimed otherwise.
    if (
      !AMBIGUOUS_ACRONYMS.has(a) &&
      aSlug !== null &&
      new RegExp(`(?:^|-)${a.toLowerCase()}'?s?(?:-|$)`).test(aSlug)
    ) {
      hits.push({ rule: 'slug-acronym', detail: a });
    }
  }
  // The designation NAMES, independent of any acronym. A benign expansion still suppresses:
  // "Correlated Colour Temperature" does not make "carpet cleaning technician" acceptable, but
  // the two never co-occur, and skipping is consistent with how the acronym rules behave.
  // Normalise "&" to "and" before phrase matching. `Trauma & Crime Scene Technician` escaped
  // while the "and" spelling was caught; enumerating both variants per designation is a list
  // that goes stale silently, so normalise once instead.
  // Hyphens and underscores BETWEEN words are normalised to spaces first. Independent review of
  // PR #674 found `Water Damage Restoration-Technician` returned clean while the identical
  // spaced form fired — a designation is the designation however its author punctuated it, and
  // a licence guard that a hyphen defeats is not one. Scoped to separators sitting between two
  // letters, so hyphenated ordinary words are untouched.
  let lowerTitle = fTitle
    .toLowerCase()
    .replace(/\s*[&/+]\s*/g, ' and ')
    // Any dash between two letters, not just ASCII: "Applied–Structural–Drying" (en dash) passed
    // independent review on 06/10/2026 while the hyphenated form was caught.
    .replace(/(?<=[a-z])[-_\u2010-\u2015\u2212](?=[a-z])/g, ' ');
  // An exact IICRC-approved CEC class (registry slug AND registry title, both) carries the
  // IICRC's own wording, so its title and slug are blanked for the phrase rules only. A
  // registry slug under any other title, or a registry title under any other slug, is not exempt.
  let phraseSlug = fSlug;
  const approved = APPROVED_CLASS_TITLES.get(fSlug);
  // Only " | CARSI" suffixes may follow; any other trailing text is a different title
  // (independent review, 06/10/2026: "… | CARSI Masterclass" was exempted).
  // The class's enrol page (`/courses/<slug>/enrol`) titles itself "Enrol in <title> | CARSI"
  // (GP-826). That one fixed wrapper is accepted; any other prefix or suffix is a different title.
  const coreTitle = lowerTitle.replace(/(?:\s*\|\s*carsi)+\s*$/, '').trim();
  if (approved && (coreTitle === approved || coreTitle === `enrol in ${approved}`)) {
    lowerTitle = lowerTitle.replace(approved, ' ');
    phraseSlug = '';
  }
  for (const phrases of Object.values(DESIGNATION_PHRASES)) {
    // NO benign-expansion skip here. The whitelist exists because an ACRONYM's letters collide
    // with an industry term (CCT / correlated colour temperature, RRT / rapid response team).
    // A spelled-out designation has no such collision — `Carpet Cleaning Technician` is the
    // designation whatever else the title mentions. Skipping it here hid the phrase entirely,
    // which independent review rated P0 against the never-silent invariant.
    for (const ph of phrases) {
      const slugPh = ph.replace(/[ &]+/g, '-');
      // Slugs drop "and" as often as they keep it: trauma-crime-scene-technician and
      // trauma-and-crime-scene-technician are the same branding.
      const slugPhNoAnd = ph.replace(/ and /g, ' ').replace(/[ &]+/g, '-');
      const ti = lowerTitle.indexOf(ph);
      const si =
        phraseSlug.indexOf(slugPh) !== -1 ? phraseSlug.indexOf(slugPh) : phraseSlug.indexOf(slugPhNoAnd);
      if (ti === -1 && si === -1) continue;
      const titleAudience = ti === -1 || isAudienceUsage(lowerTitle, ph, ti);
      const slugAudience =
        si === -1 ||
        isAudienceUsage(phraseSlug, phraseSlug.slice(si).startsWith(slugPh) ? slugPh : slugPhNoAnd, si);
      // Branding on EITHER surface is a violation. Audience on BOTH is a note, never silence.
      hits.push({
        rule: titleAudience && slugAudience ? 'designation-phrase-audience' : 'designation-phrase',
        detail: ph,
      });
      break;
    }
  }

  // "-aligned" is banned ONLY when what precedes it is an IICRC discipline designation. A bare
  // /-aligned/ flagged `AS/NZS-aligned Electrical Safety …`, which is not merely legitimate —
  // CLAUDE.md REQUIRES AS/NZS framing on Australian course content, so the guard was flagging
  // the house style it exists to protect. ANSI-, ISO- and AS/NZS-aligned are all correct
  // nominative usage; only the designations are branding.
  // Up to two intervening tokens, so `IICRC CEC-aligned` and `IICRC CEC aligned` are caught as
  // well as `IICRC-aligned`. Bounded at two on purpose: an unbounded gap would make
  // "IICRC CEC Accredited courses, AS/NZS aligned" — the phrasing CLAUDE.md REQUIRES — match.
  const alignedRe = new RegExp(
    `\\b(?:${[...BANNED_ACRONYMS, 'IICRC'].join('|')})(?:[-\\s][A-Za-z]{2,12}){0,2}[-\\s]?aligned\\b`,
    'i',
  );
  const alignedHit = fTitle.match(alignedRe);
  if (alignedHit) hits.push({ rule: 'title-aligned', detail: `"${alignedHit[0]}"` });
  return hits;
}

/**
 * Read a slug the way the browser resolves it, not the way the sitemap spells it.
 *
 * Independent review (gpt-5.5-high, 2026-08-19) listed `/courses/w%72t-hidden` in a sitemap:
 * it serves the same page as `/courses/wrt-hidden`, but the raw URL tail contains no `wrt` and
 * the slug rules never fired. A query string did the same job — `/courses/wrt?utm=1` made the
 * tail `wrt?utm=1`.
 */
export function slugOf(url) {
  // WHATWG URL, not hand-rolled splitting. Round 2 caught a query string and a percent-encoded
  // slug; round 3 caught `/courses/wrt/.`, which every browser resolves to `/courses/wrt/` but
  // tail-splitting read as the slug ".". Three rounds, three hand-rolled parsers beaten by a
  // real one — dot segments, and whatever the fourth round would have found, belong to the URL
  // parser that already implements the standard.
  let path;
  try {
    path = new URL(url, 'https://carsi.invalid').pathname;
  } catch {
    // A sitemap is not guaranteed to hold parseable URLs. Losing the audit of one entry to a
    // thrown error is the guard going quiet, which is the thing it exists to prevent.
    path = url.split('#')[0].split('?')[0];
  }
  // The slug is the segment right after `/courses/`, not the last one. A course sub-page such as
  // `/courses/<slug>/enrol` (sitemap, PR #1427) has the course slug in the middle: reading the
  // last segment made every such page the slug "enrol", which missed the approved-class
  // exemption (GP-826) and hid a banned slug (`/courses/wrt-essentials/enrol`) from the slug
  // rules. A path with no `/courses/` segment keeps the old last-segment reading.
  const segments = path.split('/').filter(Boolean);
  const at = segments.indexOf('courses');
  const raw = (at !== -1 && at + 1 < segments.length ? segments[at + 1] : segments.pop()) || '';
  try {
    return decodeURIComponent(raw);
  } catch {
    // Malformed percent-encoding (a literal `%` in a real slug): read it as written rather
    // than throwing away the audit of a URL that is otherwise perfectly checkable.
    return raw;
  }
}

/** A live course is one whose title is not the soft-404 marker. Status is never consulted. */
export function isLiveCourse(title) {
  return Boolean(title) && !title.includes(NOT_FOUND_MARKER);
}

export const DEFAULT_FETCH_TIMEOUT_MS = 15000;

/**
 * Every request is bounded. A server that accepts the connection and then says nothing used to
 * hold the audit open indefinitely, and an audit that never returns is an audit that never
 * fails — in CI it burns the job timeout and reports as infrastructure flake, by hand it looks
 * like a slow network. Either way the licence question goes unanswered while reading as "not a
 * violation", which is the exact silence this guard exists to break.
 *
 * A malformed override is refused rather than coerced. `Number.parseInt('abc')` is NaN, and
 * `AbortSignal.timeout(NaN)` aborts at 0ms — so a typo in the env var would abort every request
 * instantly and the audit would blame the network for a configuration mistake.
 */
export function parseFetchTimeout(raw) {
  if (raw === undefined || raw === '') return DEFAULT_FETCH_TIMEOUT_MS;
  const ms = Number(raw);
  if (!Number.isInteger(ms) || ms <= 0) {
    throw new Error(
      `CARSI_FETCH_TIMEOUT_MS must be a positive whole number of milliseconds, got ${JSON.stringify(raw)}`,
    );
  }
  return ms;
}

async function fetchText(url, timeoutMs) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'carsi-live-catalogue-guard' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  // A non-2xx body is not a course page. Without this, a 500 rendering "Server Error | CARSI"
  // satisfied isLiveCourse() and was counted as a clean live course — the guard reporting
  // "clean" about a page it never really read. The soft-404 case is untouched: that is a real 200.
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * The four an HTML parser decodes even with the closing semicolon missing, for legacy
 * compatibility. `&apos` is deliberately absent — it is not on that list and needs its
 * semicolon, and inventing a decode a browser would not perform manufactures false positives.
 */
const SEMICOLON_OPTIONAL = new Set(['amp', 'lt', 'gt', 'quot']);

/**
 * Decode HTML character references in ONE pass.
 *
 * Named entities alone were not enough: a title served as `&#87;RT` or `&#x57;RT` reached
 * scanCourse still encoded, so every acronym rule stayed silent. That is the same evasion class
 * the lookalike-character folding already covers, arriving through a different door.
 *
 * Single pass on purpose. Decoding twice would turn an author's deliberately escaped
 * `&amp;#87;RT` — which a browser renders as the literal text "&#87;RT" — into "WRT" and flag a
 * page that never displayed the acronym. A guard that invents violations gets switched off.
 */
export function decodeEntities(text) {
  // The semicolon is OPTIONAL on the numeric forms and the digits are UNBOUNDED, because that is
  // what an HTML parser does: `&#87RT` and `&#000000087;RT` both display as WRT. Requiring the
  // semicolon and capping the digits at seven was a licence bypass, found by review round 2.
  //
  // The named alternatives are listed EXPLICITLY rather than as a generic `[a-zA-Z]+` run. A
  // generic run is greedy, so `&ampWRT` would match "ampWRT", find no such entity, and leave the
  // acronym hidden behind "amp" — while a browser renders it `&WRT`.
  return text.replace(
    /&(#\d+;?|#[xX][0-9a-fA-F]+;?|amp;?|lt;?|gt;?|quot;?|apos;|[a-zA-Z][a-zA-Z0-9]*;)/g,
    (full, body) => {
      const core = body.endsWith(';') ? body.slice(0, -1) : body;
      if (core[0] === '#') {
        const hex = core[1] === 'x' || core[1] === 'X';
        const digits = hex ? core.slice(2) : core.slice(1);
        const code = Number.parseInt(digits, hex ? 16 : 10);
        // Out of range, or a lone surrogate: leave it exactly as written rather than throwing.
        // An audit that crashes on a malformed title tells us less than one that reads it
        // literally.
        if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return full;
        if (code >= 0xd800 && code <= 0xdfff) return full;
        return String.fromCodePoint(code);
      }
      if (core === body && !SEMICOLON_OPTIONAL.has(core)) return full;
      const named = NAMED_ENTITIES[core];
      return named === undefined ? full : named;
    },
  );
}

export function titleOf(html) {
  const m = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (!m) return '';
  return decodeEntities(m[1]).trim();
}

/**
 * The one report shape for "I could not look". Module scope on purpose: the top-level handler
 * needs the identical shape, and when the two were written separately the unexpected-failure
 * path printed human text to stderr and left stdout EMPTY. A consumer then got a parse error
 * instead of a reason, which is indistinguishable from a crashed run — the same "silence reads
 * as success" defect this whole guard exists to prevent.
 */
export function cannotAuditReport(reason) {
  return { site: SITE, error: reason, checked: 0, violations: [], notes: [] };
}

/** Emit that report and leave with code 2. Never 0: "I could not look" is not "nothing is wrong". */
function emitCannotAudit(reason, asJson, extra = []) {
  if (asJson) {
    console.log(JSON.stringify(cannotAuditReport(reason), null, 2));
  } else {
    console.error(`cannot audit: ${reason}`);
    for (const line of extra) console.error(line);
  }
  process.exit(2);
}

async function main() {
  const asJson = process.argv.includes('--json');
  const cannotAudit = (reason, extra = []) => emitCannotAudit(reason, asJson, extra);

  // Validated before any request, so a malformed override is named as a configuration error
  // rather than surfacing later as a site-wide network failure.
  const timeoutMs = parseFetchTimeout(process.env.CARSI_FETCH_TIMEOUT_MS);

  let courseUrls;
  try {
    const sitemap = await fetchText(`${SITE}/sitemap.xml`, timeoutMs);
    courseUrls = [...new Set(sitemap.match(/https?:\/\/[^<\s]*?\/courses\/[^<\s]+/g) || [])];
  } catch (err) {
    cannotAudit(`sitemap fetch failed for ${SITE} — ${err.message}`);
  }

  if (courseUrls.length === 0) {
    cannotAudit(`sitemap at ${SITE} listed no course URLs.`, [
      'Refusing to exit 0 — a guard that reached nothing has not checked anything.',
    ]);
  }

  const results = [];
  for (const url of courseUrls) {
    const slug = slugOf(url);
    try {
      results.push({ slug, url, title: titleOf(await fetchText(url, timeoutMs)) });
    } catch (err) {
      results.push({ slug, url, title: '', error: err.message });
    }
  }

  const failed = results.filter((r) => r.error);
  const live = results.filter((r) => isLiveCourse(r.title));
  // A sitemap URL that is neither a live course nor the exact soft-404 marker used to be dropped
  // silently: not scanned, not counted as a failure. That is unaudited surface reported as clean.
  const unaccounted = results.filter(
    (r) => !r.error && !isLiveCourse(r.title) && !(r.title || '').includes(NOT_FOUND_MARKER),
  );

  // Scan every successfully fetched URL, not only the live ones: the slug rules do not depend on
  // the title, so a banned slug must still be caught when the title is missing or is a soft-404.
  const scanned = results.filter((r) => !r.error).map((c) => ({ ...c, hits: scanCourse(c) }));
  const isNote = (h) => h.rule === 'designation-phrase-audience';
  // A course whose ONLY hits are audience notes does not block; it is listed for a human.
  const violations = scanned.filter((c) => c.hits.some((h) => !isNote(h)));
  const notes = scanned.filter((c) => c.hits.length > 0 && c.hits.every(isNote));

  // Computed BEFORE any output so it can ride in the single JSON object. Emitting it as a
  // second document was the round-14 P1: one unparseable path traded for another.
  const coverageShortfall = failed.length || unaccounted.length
    ? `${failed.length} URL(s) could not be fetched and ${unaccounted.length} returned no usable title — coverage is incomplete.`
    : null;
  const auditError =
    live.length === 0
      ? `fetched ${results.length} course URLs, none returned a usable title.`
      : coverageShortfall;

  if (asJson) {
    console.log(
      JSON.stringify(
        {
          site: SITE,
          checked: live.length,
          violations,
          notes,
          ...(auditError ? { error: auditError } : {}),
        },
        null,
        2,
      ),
    );
  } else {
    console.log(`Live catalogue licence audit — ${SITE}`);
    console.log(`  sitemap course URLs: ${courseUrls.length}`);
    console.log(`  live (title is not "${NOT_FOUND_MARKER}"): ${live.length}`);
    if (failed.length) console.log(`  fetch failures: ${failed.length}`);
    for (const n of notes) {
      console.log(`\n· ${n.slug}  (audience wording — review, does not block)`);
      console.log(`    title: ${n.title}`);
      for (const h of n.hits) console.log(`    ${h.rule}: ${h.detail}`);
      console.log(`    ${n.url}`);
    }
    for (const v of violations) {
      console.log(`\n✗ ${v.slug}`);
      console.log(`    title: ${v.title}`);
      for (const h of v.hits) console.log(`    ${h.rule}: ${h.detail}`);
      console.log(`    ${v.url}`);
    }
  }

  // A banned slug is readable from the URL, so report it even when coverage is incomplete —
  // refusing to audit must not swallow a breach already in hand.
  if (violations.length) {
    console.error(
      `\n${violations.length} live course(s) carry banned IICRC discipline branding. ` +
        'Course data is edited through the admin session, not this repo — see DECISIONS #16 ' +
          'and BACKLOG #31.',
    );
    process.exit(1);
  }


  if (auditError && !coverageShortfall) {
    if (!asJson) console.error(`cannot audit: ${auditError}`);
    process.exit(2);
  }

  // Non-vacuity is part of the pass, so the count is always stated. "Clean" without a number is
  // indistinguishable from "checked nothing".
  // Only in text mode: a trailing human line after the JSON object made --json output
  // unparseable for any clean or note-only audit.
  if (!asJson) console.log(`\n✓ ${live.length} live courses clean.`);
  if (failed.length || unaccounted.length) {
    for (const u of unaccounted) console.error(`  unaudited (no usable title): ${u.url}`);
    console.error(
      `but ${failed.length} URL(s) could not be fetched and ${unaccounted.length} returned no ` +
        'usable title — coverage is incomplete.',
    );
    process.exit(2);
  }
}

// isEntryPoint compares real paths, so neither a space in the checkout path nor a symlinked
// invocation can silently disarm the check (scripts/lib/is-entry-point.mjs).
if (isEntryPoint(import.meta.url)) {
  // Through the SAME emitter as every other failure. Written separately, this handler printed to
  // stderr and left stdout empty, so `--json` promised a parseable object on every exit path and
  // broke that promise on the one path a consumer least expects: the unexpected one.
  main().catch((err) => emitCannotAudit(err && err.message ? err.message : String(err), process.argv.includes('--json')));
}
