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

/** Mentions an IICRC S-standard (S100/S220/S300/S500/S520/S540/S590 …). */
const STANDARD_MENTION = /\b(?:ANSI\s*\/\s*)?IICRC\s*\/?\s*S\s*-?\d{3}\b|\bANSI\/IICRC\b/i;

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

/** Signs of standard body text in `text`, without needing the standard's name beside it. */
function densityOf(text: string): { clauses: number; cites: number; shalls: number } {
  const clauses = countMatches(text, CLAUSE_NUMBER);
  return {
    clauses,
    cites: clauses + countMatches(text, DOTTED_SECTION),
    shalls: countMatches(text, NORMATIVE_SHALL),
  };
}

/**
 * Scan the parts of ONE submission or draft. A standard named in any part (a title, a module
 * heading) counts for every part, so splitting the name from the copied text does not hide it.
 * The signs are counted for each part, then over all parts together, so spreading the copied text
 * out does not hide it either. Naming a standard on its own passes.
 */
export function scanRelatedForStandardExcerpts(
  parts: Array<{ text: string; where?: string }>
): StandardExcerptHit[] {
  if (!parts.some((p) => STANDARD_MENTION.test(p.text))) return [];
  const named = scanManyForStandardExcerpts(parts);
  const scored = parts.map((p) => ({ ...p, ...densityOf(p.text) }));
  const total = {
    length: parts.reduce((sum, p) => sum + p.text.length, 0),
    // Not "Section 2.5": a long course cites sections of public guides, a few to a lesson.
    clauses: scored.reduce((sum, p) => sum + p.clauses, 0),
    shalls: scored.reduce((sum, p) => sum + p.shalls, 0),
  };
  if (total.length < MIN_LENGTH) return named;
  let flagged = scored.filter((p) => p.cites >= 3 || p.shalls >= 3);
  if (flagged.length === 0 && (total.clauses >= 3 || total.shalls >= 3)) {
    // Spread thin: no single part is dense, so name every part that carries a sign.
    flagged = scored.filter((p) => p.clauses > 0 || p.shalls > 0);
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
