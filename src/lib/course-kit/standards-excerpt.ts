/**
 * IICRC standards verbatim-excerpt heuristic (cite-density check).
 *
 * Licence-critical (CLAUDE.md § "IICRC standards IP + AI use"): IICRC standards are
 * copyright-protected, and the IICRC's published AI Use Policy prohibits entering its
 * standards into AI tooling and creating AI derivatives of them. CARSI courses may
 * reference a standard nominatively ("aligned to AS-IICRC S500:2025") but must never
 * reproduce its text beyond a brief, attributed reference.
 *
 * This is a REPORTER, like the banned-phrase scanner: it flags lesson text that LOOKS
 * like a pasted standard excerpt so a human clears it before ship. Heuristic: the text
 * names an IICRC S-standard AND shows the cite-density signature of standard body text —
 * clustered clause numbering (e.g. "12.3.4", "Section 4.2") and/or repeated normative
 * "shall" language, which authored course prose essentially never has.
 */

/**
 * The IICRC's own standard numbers. Capital S, so section 210 of an Act ("s 210") is not one. Only the
 * restoration standards also count in lower case ("aligned to s500").
 */
const CODE =
  '(?:S[ -]?(?:100|210|220|300|410|500|520|530|540|550|590|600|700|710|760|800)|s-?(?:500|520|540|590|700|710))';

/** A room or a machine that happens to share a number: "the S600 dehumidifier", "to S300 mode". */
const NOT_A_THING =
  '(?!\\d|\\s+(?:mode|dehumidifiers?|units?|machines?|models?|series|rooms?|fans?)\\b)';

const STANDARD_NAMES = [
  // In full, with any number.
  /\bANSI\s*\/\s*IICRC\b|\bIICRC\b[^.]{0,24}?\bS[ -]?\d{3}\b/i,
  // Any code joined to an edition year: "S500:2025", "S410-2020".
  /\bS[ -]?[1-9]\d{2}\s?[:/–-]\s?(?:19|20)\d{2}\b/,
  // A known code beside an edition year: "s500:2025", "S410 (2025)", "S100, 2021".
  new RegExp(`\\b${CODE}\\s?[:,/(\\[–-]?\\s?[(\\[]?(?:19|20)\\d{2}\\b`),
  // A code used as a standard: "the S100", "aligned to s520", "S300 section 4".
  new RegExp(
    `\\b(?:[Tt]he|[Ss]tandards?|[Uu]nder|[Pp]er|[Ww]ith|[Tt]o|[Ii]n|[Oo]f)\\s${CODE}\\b${NOT_A_THING}`
  ),
  new RegExp(`\\b${CODE}\\s(?:[Ss]tandard|[Ss]ection|[Cc]lause)\\b`),
  // The restoration standards alone, unless the word before says it is a room or a machine.
  /(?<!\b(?:room|model|unit|type|suite|locker|dehumidifier|no\.)\s)\bS[ -]?(?:500|520|540|590|700|710)\b/i,
];

const namesStandard = (text: string): boolean => {
  const plain = text.replace(/\u00a0/g, ' ');
  return STANDARD_NAMES.some((name) => name.test(plain));
};

/** Deep clause numbers ("12.3.4") — measurement decimals ("2.5 m") have one dot, not two. */
const CLAUSE_NUMBER = /\b\d{1,2}\.\d{1,2}\.\d{1,3}\b/g;

const CITE_NUMBER = String.raw`\d{1,2}(?:\.\d{1,2})*(?:\([a-z0-9]{1,3}\))*`;

/** "Section 4.2", "Clause 4.2", "§ 12.3", with the rest of a list: "Sections 10.2, 10.3 and 10.4". */
const SECTION_LIST = new RegExp(
  String.raw`(?:\bSections?|\bSecs?\.|\bClauses?|§)\s*(${CITE_NUMBER}(?:\s?(?:[,;&]|\band\b|\bor\b)(?:\s?(?:and|or)\b)?\s?${CITE_NUMBER})*)`,
  'gi'
);

/** How many sections are cited. `dotted` counts only "4.2": an Act is cited as "section 19". */
function countSections(text: string, dotted = false): number {
  let count = 0;
  for (const [, list] of text.matchAll(SECTION_LIST)) {
    count +=
      list.match(dotted ? /\d+(?:\.\d+)+/g : /\d+(?:\.\d+)*(?:\([a-z0-9]{1,3}\))*/gi)?.length ?? 0;
  }
  return count;
}

/** Normative requirement language characteristic of standard body text. */
const NORMATIVE_SHALL = /\bshall\b/gi;

/** Minimum text length before the heuristic applies (short blurbs cannot be excerpts). */
const MIN_LENGTH = 280;

export interface StandardExcerptHit {
  /** Caller-supplied locator (e.g. lesson id / module title). */
  where?: string;
  reason: string;
  /** First 200 characters of the offending text for triage. */
  sample: string;
}

function countMatches(text: string, re: RegExp): number {
  return text.match(re)?.length ?? 0;
}

/**
 * Scan one extracted text block. Returns a hit when the block names an IICRC standard
 * and carries standard-body cite density; null otherwise.
 */
export function scanTextForStandardExcerpt(
  text: string,
  where?: string
): StandardExcerptHit | null {
  if (!text || text.length < MIN_LENGTH) return null;
  if (!namesStandard(text)) return null;

  const clauseNumbers = countMatches(text, CLAUSE_NUMBER);
  const sectionCites = countSections(text);
  const shallCount = countMatches(text, NORMATIVE_SHALL);

  const citeCount = clauseNumbers + sectionCites;
  const reasons: string[] = [];
  if (citeCount >= 3) {
    reasons.push(`${citeCount} clause/section citations`);
  }
  if (shallCount >= 3) {
    reasons.push(`${shallCount} normative "shall" clauses`);
  }
  if (reasons.length === 0) return null;

  return {
    where,
    reason:
      `Possible verbatim IICRC standard excerpt (${reasons.join(' + ')} alongside an ` +
      'S-standard mention). Standards are copyright-protected — reference them nominatively, ' +
      'never reproduce their text (CLAUDE.md § "IICRC standards IP + AI use").',
    sample: text.slice(0, 200),
  };
}

/** Scan many labelled text blocks at once. */
export function scanManyForStandardExcerpts(
  entries: Array<{ text: string; where?: string }>
): StandardExcerptHit[] {
  const hits: StandardExcerptHit[] = [];
  for (const e of entries) {
    const hit = scanTextForStandardExcerpt(e.text, e.where);
    if (hit) hits.push(hit);
  }
  return hits;
}

/** Something else whose sections a course may cite: a law, or a public guide. */
const OTHER_SOURCE =
  /\b(?:Act|Regulations?|Code|guide|guidelines?|guidance|handbook|legislation|WorkSafe|SafeWork|contract|agreement|SDS|safety data sheets?)\b/i;

type Density = { cites: number; spread: number; shalls: number };

/**
 * Signs of standard body text in one part. `cites` judges the part on its own. `spread` is what it
 * adds to the total over all parts: clause numbers, plus the section citations in every sentence
 * that does not itself name a law or a public guide. A law named in the next
 * sentence excuses nothing. A sentence that names both still needs a person's eye.
 */
function densityOf(text: string): Density {
  const clauses = countMatches(text, CLAUSE_NUMBER);
  const ownSections = text
    // A list that wraps onto the next line is one sentence. Any other new line starts a new one.
    .replace(/([,;&]|\band|\bor)[ \t]*\r?\n[ \t]*(?=(?:and |or )?\d)/g, '$1 ')
    .split(/(?<=[.!?])\s+(?=[A-Z§])|\n/)
    .filter((sentence) => namesStandard(sentence) || !OTHER_SOURCE.test(sentence))
    .reduce((sum, sentence) => sum + countSections(sentence), 0);
  return {
    cites: clauses + Math.max(ownSections, countSections(text, true)),
    spread: clauses + ownSections,
    shalls: countMatches(text, NORMATIVE_SHALL),
  };
}

/**
 * Scan the parts of ONE submission or draft. A standard named in any part (a title, a module
 * heading) counts for every part, so splitting the name from the copied text does not hide it.
 * The signs are counted for each part, then over all parts together, so spreading the copied text
 * out does not hide it either. Naming a standard on its own passes.
 *
 * `context` is text the parts came from, such as the original course. It can supply the name of the
 * standard. It is not scanned here, because it was checked before it was sent.
 */
export function scanRelatedForStandardExcerpts(
  parts: Array<{ text: string; where?: string }>,
  context: Array<{ text: string }> = []
): StandardExcerptHit[] {
  if (![...parts, ...context].some((p) => namesStandard(p.text))) return [];
  const named = scanManyForStandardExcerpts(parts);
  const scored = parts.map((p) => ({ ...p, ...densityOf(p.text) }));
  const total = (key: 'spread' | 'shalls') => scored.reduce((sum, p) => sum + p[key], 0);
  if (parts.reduce((sum, p) => sum + p.text.length, 0) < MIN_LENGTH) return named;

  let flagged = scored.filter((p) => p.cites >= 3 || p.shalls >= 3);
  if (flagged.length === 0 && (total('spread') >= 3 || total('shalls') >= 3)) {
    // Spread thin: no single part is dense, so name every part that carries a sign.
    flagged = scored.filter((p) => p.spread > 0 || p.shalls > 0);
  }
  return [
    ...named,
    ...flagged
      .filter((p) => !named.some((hit) => hit.where === p.where))
      .map((p) => ({
        where: p.where,
        reason:
          `Possible verbatim IICRC standard excerpt (${p.cites} clause citations and ${p.shalls} ` +
          'normative "shall" clauses here, in text that names an S-standard elsewhere). ' +
          'Standards are copyright-protected: name them, never reproduce their text.',
        sample: p.text.slice(0, 200),
      })),
  ];
}
