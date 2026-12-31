/**
 * What a person can read in a field, however it was typed.
 *
 * A field reaches the checks as plain text, HTML, Markdown or a mix, and nothing says which. So a
 * check reads it every way it could be shown, and judges each reading on its own. Adding the
 * readings together would count the same citation twice.
 */
import { decodeEntities, extractAttributes, htmlToLines } from './html-extract';

/** How many times a field may have been encoded: `&amp;nbsp;` takes two passes to become a space. */
const MAX_PASSES = 4;

/** Attributes that hold drawing data, addresses or styling. Their numbers are not words. */
const NOT_WORDS =
  /\s(?:d|points|viewbox|transform|gradienttransform|style|href|src|srcset|class|id|values|keytimes|keysplines|stroke-dasharray)\s?=\s?(?:"[^"]*"|'[^']*')/gi;

/**
 * One way of writing each character, with tidy spaces. Line breaks stay, one at a time, because a
 * new line can start a new sentence.
 */
export function tidyText(text: string): string {
  return (
    text
      // Accents typed apart, full-width letters and ligatures. A raised or lowered figure is a
      // footnote mark, so it is kept apart from the number before it.
      .replace(/[\u00b2\u00b3\u00b9\u2070-\u209f]/g, ' ')
      .normalize('NFKC')
      // Characters that take no room on the page.
      .replace(
        /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff]/g,
        ''
      )
      .replace(/[\u2010-\u2015\u2212\u2043\ufe58\ufe63]/g, '-')
      .replace(/[\r\n\u0085\u2028\u2029\v\f]+/g, '\n')
      // Columns pasted from a spreadsheet or a Word table.
      .replace(/\t+/g, ' | ')
      .replace(/[^\S\n]+/g, ' ')
      .replace(/ ?\n[ \n]*/g, '\n')
      .trim()
  );
}

/**
 * Every different way the field could be shown, tidied. Empty for a blank field. With `headings` on, a
 * heading inside a table cell is on a line of its own.
 */
export function visibleReadings(raw: string, headings = false): string[] {
  const readings = new Set([tidyText(decodeEntities(raw.replace(NOT_WORDS, ' ')))]);
  let current = raw;
  for (let pass = 0; pass < MAX_PASSES; pass += 1) {
    if (!/[<&]/.test(current)) break;
    // Descriptions of pictures and hover labels are read out or shown too.
    const { labels } = extractAttributes(current);
    const next = [htmlToLines(current, headings), ...labels].join('\n');
    if (next === current) break;
    readings.add(tidyText(next));
    current = next;
  }
  readings.delete('');
  return [...readings];
}

/** The field as it is normally shown: tags gone, entities decoded, spaces tidy. */
export function visibleText(raw: string): string {
  return tidyText(htmlToLines(raw));
}
