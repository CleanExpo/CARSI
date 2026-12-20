/**
 * IICRC CEC banned-phrase scanner for extracted course text (GP-488).
 *
 * The engine runs these over every string it lifts out of a lesson so a bad
 * phrasing in delivered content is surfaced at scaffold time, not at ship time.
 *
 * The patterns MIRROR the release-blocking guard in
 * `scripts/check-iicrc-terminology.mjs` (Linear GP-451). That guard is a plain
 * `node` .mjs script and cannot import this TS module, so the rules are
 * duplicated here deliberately — keep the two lists in sync. This scanner is a
 * REPORTER (it lists hits) and does not replace the guard's release gate.
 */
import { APPROVED_FOR_IICRC_CECS, IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
import { RIVALS, rivalsNamedIn } from '@/lib/brand-exclusions';

export interface BannedPhraseRule {
  re: RegExp;
  /** If this also matches, the primary hit is a compliant phrasing (skip it). */
  allow: RegExp | null;
  message: string;
}

const WORDING_RULES: BannedPhraseRule[] = [
  {
    re: /\bIICRC[\s-]+courses?\b/i,
    allow: /\bIICRC[\s-]+(CEC|Continuing[\s-]+Education[\s-]+Credit)/i,
    message: 'Use "IICRC CEC course(s)", not "IICRC course(s)".',
  },
  {
    re: /\bIICRC[\s-]*(certification|certified)[\s-]+courses?\b/i,
    allow: null,
    message: 'CARSI does not deliver IICRC certification courses — say "IICRC CEC course(s)".',
  },
  {
    re: /\b(get|getting|become|becoming|be|earn(?:ing)?)\s+IICRC[\s-]*certified\b/i,
    allow: null,
    message: 'CARSI does not make you "IICRC certified" — it delivers IICRC CEC courses.',
  },
  {
    re: /IICRC[\s-]*certif\w*\s+with\s+CARSI/i,
    allow: null,
    message: 'Do not imply CARSI grants IICRC certification.',
  },
  {
    re: /\bIICRC[\s-]*Accredited\b/i,
    allow: null,
    message: `Say "${IICRC_APPROVED_CEC_PROVIDER}" (GP-704); never call CARSI or a course accredited.`,
  },
  {
    re: /\bIICRC[\s-]*accredited[\s-]+courses?\b/i,
    allow: null,
    message: `CARSI courses are not accredited by the IICRC — a single approved class is "${APPROVED_FOR_IICRC_CECS}".`,
  },
  {
    re: /\bIICRC[\s-]+courses?[\s-]+accredit\w*\b/i,
    allow: null,
    message: `Do not imply that the IICRC approves CARSI's courses as a whole — a single approved class is "${APPROVED_FOR_IICRC_CECS}".`,
  },
  {
    re: /\bIICRC[\s-]+Approved[\s-]+(School|Instructor)\b/i,
    allow: /\b(through|via|from|at)\s+(an?\s+)?IICRC[\s-]+approved\s+school\b/i,
    message:
      'CARSI is not an IICRC Approved School or Instructor — never claim that status (it is a separate IICRC licence class).',
  },
  {
    re: /endorsed[\s-]+by[\s-]+(the[\s-]+)?IICRC/i,
    allow: null,
    message: 'The IICRC does not endorse providers — never claim IICRC endorsement.',
  },
  {
    re: /IICRC[\s-]+endorsed/i,
    allow: null,
    message: 'The IICRC does not endorse providers — never claim "IICRC endorsed".',
  },
  {
    re: /IICRC[\s-]+partner(ship)?/i,
    allow: null,
    message: 'CARSI is an approved CEC provider, not an IICRC partner — never claim an IICRC partnership.',
  },
  {
    re: /promoted[\s-]+by[\s-]+(the[\s-]+)?IICRC/i,
    allow: null,
    message: 'The IICRC does not promote any particular educational provider — never claim IICRC promotion.',
  },
];

const brandMessage = (name: string) =>
  `${name} is another training business. CARSI names no other training business on any surface (founder rule) — remove it.`;

/** Every rule, for a caller that runs the patterns itself (scripts/audit-live-iicrc-claims.ts). */
export const BANNED_PHRASE_RULES: BannedPhraseRule[] = [
  ...WORDING_RULES,
  ...RIVALS.map((r) => ({ re: r.re, allow: null, message: brandMessage(r.name) })),
];

export interface BannedPhraseHit {
  text: string;
  message: string;
  /** Optional locator (e.g. lesson id or module title) supplied by the caller. */
  where?: string;
}

/** Scan one string; return every banned-phrase rule it trips. */
export function scanText(text: string, where?: string): BannedPhraseHit[] {
  const hits: BannedPhraseHit[] = [];
  for (const rule of WORDING_RULES) {
    if (rule.re.test(text) && !(rule.allow && rule.allow.test(text))) {
      hits.push({ text: text.slice(0, 160), message: rule.message, where });
    }
  }
  return [...hits, ...scanBrandNames(text, where)];
}

/**
 * Founder rule: CARSI names no other training business (src/lib/brand-exclusions.ts). Also used on
 * its own for link targets, where the wording rules above do not apply.
 */
export function scanBrandNames(text: string, where?: string): BannedPhraseHit[] {
  return rivalsNamedIn(text).map((name) => ({
    text: text.slice(0, 160),
    message: brandMessage(name),
    where,
  }));
}

/** Scan many labelled strings at once. */
export function scanMany(entries: Array<{ text: string; where?: string }>): BannedPhraseHit[] {
  return entries.flatMap((e) => scanText(e.text, e.where));
}
