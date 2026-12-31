/**
 * IICRC certification and designation acronyms for the app, from data/iicrc-codes.json: the same
 * file the licence-guard scripts read (scripts/iicrc-codes.mjs). A runtime filter that decides
 * whether copy names an IICRC code uses this, never its own list (review of 08d15553).
 */
import data from '../../data/iicrc-codes.json';

type Entry = { code: string; ordinaryWord?: string };

const ENTRIES: Entry[] = [...data.certifications, ...data.designations, ...data.former];

export const IICRC_CODES: readonly string[] = ENTRIES.map((e) => e.code);

/** Codes that are also an everyday word or abbreviation, such as RFI, request for information. */
export const ORDINARY_WORD_CODES: ReadonlySet<string> = new Set(
  ENTRIES.filter((e) => e.ordinaryWord).map((e) => e.code)
);

/** Regex alternation of every code (use inside \b(?:...)\b). */
export const IICRC_CODE_ALT = IICRC_CODES.join('|');
