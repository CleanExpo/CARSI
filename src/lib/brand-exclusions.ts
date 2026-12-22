/**
 * Founder rule: CARSI names no other training business on any surface.
 *
 * data/brand-exclusions.json owns the list. This module is the one reader of it for application
 * code: the calendar and the course kit both call it, so they cannot disagree.
 */
import brandExclusions from '../../data/brand-exclusions.json';

export const RIVALS: ReadonlyArray<{ name: string; re: RegExp }> = brandExclusions.rivals.map(
  (r) => ({ name: r.name, re: new RegExp(r.pattern, r.flags) })
);

/** Characters a browser does not show: "Learn(soft hyphen)ToRestore" reads as one word. */
const INVISIBLE = /[\u00ad\u200b-\u200d\u2060\ufeff]/g;

/**
 * Decode each run of %XX codes on its own, so one broken code elsewhere in an address cannot stop
 * the rest from being read. Repeated for an address that was encoded twice.
 */
function percentDecoded(value: string): string {
  let text = value;
  for (let i = 0; i < 3; i++) {
    const next = text.replace(/(?:%[0-9a-f]{2})+/gi, (codes) => {
      try {
        return decodeURIComponent(codes);
      } catch {
        return codes;
      }
    });
    if (next === text) break;
    text = next;
  }
  return text;
}

/** The text as written, and with encoded words read as the person would read them. */
function readings(text: string): string[] {
  const shown = text.replace(INVISIBLE, '');
  // A space inside an encoded word reads as a hyphen, so ordinary lower-case prose around it
  // ("the restoration group") is never turned into an address.
  // Word by word, so a long word with no code in it is read once, not once from every letter.
  const decoded = shown.replace(/\S+/g, (word) =>
    /%[0-9a-f]{2}/i.test(word) ? percentDecoded(word).replace(/\s+/g, '-') : word
  );
  return decoded === shown ? [shown] : [shown, decoded];
}

/** The rival businesses one piece of text names. */
export function rivalsNamedIn(text: string): string[] {
  const forms = readings(text);
  return RIVALS.filter((r) => forms.some((f) => r.re.test(f))).map((r) => r.name);
}
