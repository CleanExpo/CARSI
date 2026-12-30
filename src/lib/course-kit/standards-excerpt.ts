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
 * Mentions an IICRC S-standard: the name in full, a code with an edition year in any punctuation
 * ("S500:2025", "S500 (2025)"), or a bare code used as a standard ("the S500"), but not "room S500".
 */
const STANDARD_MENTION =
  /\bANSI\s*\/\s*IICRC\b|\bIICRC\b[^.\n]{0,24}?\bS\s?-?\d{3}\b|\bS\s?-?[1-9]\d{2}\s*[:,/(–-]?\s*\(?(?:19|20)\d{2}\b|\b(?:the|standard|under|per|with|to)\s+S-?[1-9]\d{2}\b|\bS-?[1-9]\d{2}\s+(?:standard|section|clause)\b/i;

/** Deep clause numbers ("12.3.4") — measurement decimals ("2.5 m") have one dot, not two. */
const CLAUSE_NUMBER = /\b\d{1,2}\.\d{1,2}\.\d{1,3}\b/g;

/** Explicit section citations ("Section 4.2", "§ 12.3"). */
const SECTION_CITE = /(?:\bSection|§)\s*\d{1,2}(?:\.\d{1,2})*/gi;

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
  if (!STANDARD_MENTION.test(text)) return null;

  const clauseNumbers = countMatches(text, CLAUSE_NUMBER);
  const sectionCites = countMatches(text, SECTION_CITE);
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

/** As SECTION_CITE, but only "Section 4.2". An Act is cited as "section 19", which is not a clause. */
const DOTTED_SECTION = /(?:\bSection|§)\s*\d{1,2}(?:\.\d{1,2})+/gi;

/** Something else whose sections a course may cite: a law, or a public guide. */
const OTHER_SOURCE =
  /\b(?:Act|Regulations?|Code|guide|guidelines?|guidance|handbook|legislation|WorkSafe|SafeWork)\b/i;

type Density = { cites: number; spread: number; shalls: number };

/**
 * Signs of standard body text in one part. `cites` judges the part on its own. `spread` is what it
 * adds to the total over all parts: clause numbers, plus the section citations in every sentence
 * that does not itself name a law or a public guide. A word like "code" nearby excuses nothing.
 */
function densityOf(text: string): Density {
  const clauses = countMatches(text, CLAUSE_NUMBER);
  const ownSections = text
    .split(/(?<=[.!?])\s+(?=[A-Z§])|\n/)
    .filter((sentence) => STANDARD_MENTION.test(sentence) || !OTHER_SOURCE.test(sentence))
    .reduce((sum, sentence) => sum + countMatches(sentence, SECTION_CITE), 0);
  return {
    cites: clauses + Math.max(ownSections, countMatches(text, DOTTED_SECTION)),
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
  if (![...parts, ...context].some((p) => STANDARD_MENTION.test(p.text))) return [];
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
