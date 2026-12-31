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
 *
 * There is one scanner. The course builder, the course optimiser, the check in front of every AI
 * provider and the publish gate all call `scanRelatedForStandardExcerpts`; a single text is one
 * part. Each part is read in every way it could be shown (`visible-text.ts`), and `ORIGINAL` is the
 * first matcher, kept beside the newer rules so nothing it caught is lost.
 */
import { htmlToText } from './html-extract';
import { visibleReadings } from './visible-text';

export interface StandardExcerptHit {
  /** Caller-supplied locator (e.g. lesson id / module title). */
  where?: string;
  reason: string;
  /** First 200 characters of the offending text for triage. */
  sample: string;
}

/** One field, or one lesson, of a submission, a draft or a course. */
export interface ExcerptPart {
  text: string;
  where?: string;
  /** The title over the text. A code that would be too vague in a sentence names a standard here. */
  title?: string;
}

/** Minimum text length before the heuristic applies (short blurbs cannot be excerpts). */
const MIN_LENGTH = 280;
/** This many of one sign is the signature of standard body text. */
const DENSE = 3;

function countMatches(text: string, re: RegExp): number {
  return text.match(re)?.length ?? 0;
}

// ---------------------------------------------------------------------------------------------
// The original matcher. Do not loosen it: it is what the live site has always refused.
// ---------------------------------------------------------------------------------------------

const ORIGINAL = {
  name: /\b(?:ANSI\s*\/\s*)?IICRC\s*\/?\s*S\s*-?\d{3}\b|\bANSI\/IICRC\b/i,
  clause: /\b\d{1,2}\.\d{1,2}\.\d{1,3}\b/g,
  section: /(?:\bSection|§)\s*\d{1,2}(?:\.\d{1,2})*/gi,
  shall: /\bshall\b/gi,
};

function originalMatch(text: string): boolean {
  if (text.length < MIN_LENGTH || !ORIGINAL.name.test(text)) return false;
  return (
    countMatches(text, ORIGINAL.clause) + countMatches(text, ORIGINAL.section) >= DENSE ||
    countMatches(text, ORIGINAL.shall) >= DENSE
  );
}

// ---------------------------------------------------------------------------------------------
// The name of a standard.
// ---------------------------------------------------------------------------------------------

/**
 * The IICRC's own standard numbers. Capital S, so section 210 of an Act ("s 210") is not one. Only the
 * restoration standards also count in lower case ("aligned to s500").
 */
const CODE =
  '(?:S[ .-]?(?:100|210|220|300|410|500|520|530|540|550|590|600|700|710|760|800)|s-?(?:500|520|540|590|700|710))';

/** Either case for the first letter, in patterns where the case of the code itself matters. */
const either = (list: string): string =>
  list
    .split(' | ')
    .map((word) => word.replace(/^[a-z]/, (c) => `[${c.toUpperCase()}${c}]`))
    .join('|');

/**
 * One machine or one room that happens to share a number: "the S600 dehumidifier", "to S300 mode". Only
 * the singular: "S500 dehumidifiers and drying" is about the standard.
 */
const NOT_A_THING =
  `(?!\\d| (?:(?:${either('LGR | portable | commercial | industrial | refrigerant | desiccant | carpet | air | moisture | thermal')}) )?` +
  `(?:${either('mode | dehumidifier | unit | machine | model | room | suite | fan | mover | airmover | blower | scrubber | extractor | meter | heater | dryer | drier | pump | vacuum | generator | camera | logger | sensor | probe | hose | wand | battery | filter')})\\b(?! (?:sizing|size|readings?|placement|selection|set-?up|calculations?|requirements?|rules?|standards?|by)\\b))`;

const NOT_AFTER_A_THING = `(?<!\\b(?:${either('rooms? | model | unit | type | grade | suite | locker | dehumidifier | extractor | scrubber | air mover | meter | part no\\. | serial | item | no\\. | dri-?eaz | phoenix | karcher')}) )`;

/** A section of a named law: "S 500 of the Corporations Act 2001". */
const NOT_OF_AN_ACT =
  '(?!\\d|(?: ?\\(\\w{1,4}\\))* of (?:the |that |this )?(?:(?:[A-Z][\\w&,()-]{0,24}|and|of|the) ){0,8}?(?:Act|Regulations?|Rules)\\b)';
/** "the Act 2001 (Cth), s500". A capital S after a comma is a new thing: "Under the WHS Act, S500 is ...". */
const LAW_NAME = '\\b(?:Act|Regulations?|Rules)(?: (?:19|20)\\d{2})?(?: \\([A-Za-z]{2,4}\\))?';
const NOT_AFTER_AN_ACT = `(?<!${LAW_NAME} )(?<!${LAW_NAME}, (?=s))`;

const BARE_CODE = `${NOT_AFTER_A_THING}${NOT_AFTER_AN_ACT}\\b${CODE}\\b${NOT_A_THING}${NOT_OF_AN_ACT}`;

const STANDARD_NAMES = [
  ORIGINAL.name,
  // In full, with any number.
  /\bANSI ?\/ ?IICRC\b|\bIICRC\b[^.]{0,24}?\bS ?-? ?\d{3}\b/i,
  // Any code joined to an edition year: "S500:2025", "S410-2020".
  /\bS[ .-]?[1-9]\d{2} ?[:/-] ?(?:19|20)\d{2}\b/,
  // A known code beside an edition year: "s500:2025", "S410 (2025)", "S100, 2021".
  new RegExp(`\\b${CODE} ?[:,/(-]? ?\\(?(?:19|20)\\d{2}\\b`),
  // A code used as a standard: "the S100", "aligned to s520", "S300 section 4".
  new RegExp(
    `${NOT_AFTER_AN_ACT}\\b(?:[Tt]he|[Ss]tandards?|[Uu]nder|[Pp]er|[Ww]ith|[Tt]o|[Ii]n|[Oo]f|[Ff]rom|[Bb]y) ${CODE}\\b${NOT_A_THING}${NOT_OF_AN_ACT}`
  ),
  new RegExp(`\\b${CODE} (?:[Ss]tandard|[Ss]ection|[Cc]lause)\\b`),
  // The restoration standards alone, unless the words around them say it is something else.
  new RegExp(
    `${NOT_AFTER_A_THING}${NOT_AFTER_AN_ACT}\\b[Ss][ .-]?(?:500|520|540|590|700|710)\\b${NOT_A_THING}${NOT_OF_AN_ACT}`
  ),
];

/** In a title a known code is a name on its own: "S100 basics". */
const NAME_IN_TITLE = new RegExp(BARE_CODE);
/** A line that is only a code, with or without a label, is a heading: "S100", "Course title: S100". */
const HEADING_CODE = new RegExp(`(?:^|\\n)(?:[\\w ./]{1,40}:)?\\W{0,4}${CODE}\\W{0,4}(?=\\n|$)`);

/** The title lines in the prompts our own tools send: "Course title: S100 basics", "Module 2: S100". */
const PROMPT_TITLE = new RegExp(
  `(?:^|\\n)(?:[\\w ]{0,20}[Tt]itle|Course|Module \\d{1,2}(?: of \\d{1,2})?): ?${BARE_CODE}`
);

/**
 * "12.3." at the end of a line and "1" on the next. Not "12.5." and then a new step ("2. Dry it") or a new
 * sentence ("3 rooms were wet").
 */
const BROKEN_NUMBER = /(\d\.(?:\d{1,3}\.)?)\n(?=\d{1,3}\b(?!\. | (?!(?:and|or|to)\b)[a-z]))/g;

/**
 * A broken number can also run on into the sentence: "12.3." and then "1 says". The same start broken
 * three times is a list of clauses, not three readings.
 */
const BROKEN_START = /\b(\d{1,2}\.\d{1,3}\.)\n(?=\d{1,3} [a-z])/g;

function joinRepeated(text: string): string {
  const times = new Map<string, number>();
  for (const [, start] of text.matchAll(BROKEN_START))
    times.set(start, (times.get(start) ?? 0) + 1);
  return text.replace(BROKEN_START, (all, start: string) =>
    (times.get(start) ?? 0) >= 3 ? start : all
  );
}

/** Markdown marks and brackets, which can sit between a word and its number. */
function words(reading: string): string {
  return (
    joinRepeated(reading)
      // A Markdown link keeps its words.
      .replace(/\]\([^()\s]*\)/g, ' ')
      .replace(/[*`~\\]+/g, '')
      .replace(/[[\]{}_#"“”]+/g, ' ')
      // A word or a number that a PDF broke at the end of a line.
      .replace(/([a-z])-\n(?=[a-z])/g, '$1')
      .replace(/-\n(?=\d)/g, '-')
      .replace(BROKEN_NUMBER, '$1')
      // "12 . 3 . 4" and "12. 3. 4"
      .replace(/(\d) \. ?(?=\d)/g, '$1.')
      .replace(/\b(\d{1,2})\. (\d{1,2})\. (?=\d{1,3}\b)/g, '$1.$2.')
      .replace(/ {2,}/g, ' ')
      .replace(/ ?\n ?/g, '\n')
  );
}

const oneLine = (text: string): string => text.replace(/\n/g, ' ');

const namesStandard = (text: string): boolean => {
  const line = oneLine(text);
  return (
    STANDARD_NAMES.some((name) => name.test(line)) ||
    HEADING_CODE.test(text) ||
    PROMPT_TITLE.test(text)
  );
};

// ---------------------------------------------------------------------------------------------
// The signs of copied text.
// ---------------------------------------------------------------------------------------------

const CITE_NUMBER = String.raw`\d{1,2}(?:\.\d{1,3}){0,5}(?:[a-z]\b)?(?: ?\([a-z0-9]{1,3}\))*`;
const JOINER = String.raw` ?(?:[,;&/-]|\band\b|\bor\b|\bto\b|\bthrough\b)(?: ?(?:and|or)\b)? ?`;
/**
 * The second group are everyday words ("30 sec", "paragraph 2"), so they count only before a number
 * written like a clause ("para 4.2").
 */
const SECTION_WORD = String.raw`(?:\b(?:sub-?)?sections?|\bSecs?\.|\bClauses?|§{1,2}|\b(?:sec|cl|paras?|paragraphs?|chapters?)\b\.?(?=[\s(:]{0,3}\d{1,2}\.\d))`;

/** "Section 4.2", "Clause 4.2", "§ 12.3", with the rest of a list: "Sections 10.2, 10.3 and 10.4". */
const SECTION_LIST = new RegExp(
  `${SECTION_WORD}(?: nos?\\b\\.?| numbers?\\b)?[ (:]{0,3}(${CITE_NUMBER}(?:${JOINER}${CITE_NUMBER})*)`,
  'gi'
);
/** "4.1 to 4.4": the sections in between are cited too. */
const RANGE = /\b(\d{1,2}(?:\.\d{1,3}){0,3})\.(\d{1,2}) ?(?:-|to|through) ?\1\.(\d{1,2})\b/g;
/** Clause numbers, with or without a letter: "12.3.1a". */
const CLAUSE = /\b\d{1,2}\.\d{1,2}\.\d{1,3}(?=[a-z]?\b)/g;
/** "12.11.26" */
const SHORT_DATE = /^(?:0?[1-9]|[12]\d|3[01])\.(?:0?[1-9]|1[0-2])\.([2-9]\d)$/;
/** "version 1.2.3, 1.2.4 and 1.3.0", and a network address. */
const VERSIONS =
  /(?<!\b(?:this|the|current|new|latest|old|\d{4}) )\b(?:versions?|firmware|release|v) ?\d+(?:\.\d+)+(?:(?:, | and |, and )\d+(?:\.\d+)+)*|\b(?=[\d.]{0,12}\d{3})\d{1,3}(?:\.\d{1,3}){3}\b/gi;
/** The heading of a table column that lists sections. */
const COLUMN = /^(?:section|clause)s?(?: ?\/ ?(?:section|clause)s?)?(?: no\.?| numbers?)?$/i;
const COLUMN_NUMBER = /^\d{1,2}\.\d{1,3}[a-z]?(?:[,;]? (?:[A-Z\d]|and |or |to ).*)?$/;
const CELL_NUMBERS = /(?<![\w.])\d{1,2}\.\d{1,3}[a-z]?(?=$|[,;]| (?:[A-Z\d]|and |or |to ))/g;

/** Numbers like "4.2" listed under a "Section" heading, whatever is in the other columns. */
function columnNumbers(text: string): number {
  let column = -1;
  let count = 0;
  for (const line of text.split('\n')) {
    const cells = line.split('|').map((cell) => cell.trim());
    const heading = cells.findIndex((cell) => COLUMN.test(cell));
    if (heading >= 0) column = heading;
    // A line that starts in lower case is the rest of a cell that wrapped.
    else if (column >= 0 && cells.length === 1 && /^[a-z]/.test(line)) continue;
    else if (
      column >= cells.length ||
      (column >= 0 && cells.length === 1 && !COLUMN_NUMBER.test(line))
    )
      column = -1;
    else if (column >= 0 && COLUMN_NUMBER.test(cells[column]))
      count += countMatches(cells[column], CELL_NUMBERS);
  }
  return count;
}

/** Clause numbers, leaving out versions and a set of dates that share a year. */
function countClauses(text: string): number {
  const found = text.replace(VERSIONS, ' ; ').match(CLAUSE) ?? [];
  const years = found.flatMap((n) => SHORT_DATE.exec(n)?.[1] ?? []);
  const times = new Map<string, number>();
  for (const year of years) times.set(year, (times.get(year) ?? 0) + 1);
  const dates = years.filter((year) => (times.get(year) ?? 0) > 1).length;
  return found.length - dates;
}

/** A list or a citation that wraps is one sentence. Any other new line starts a new one. */
const WRAPPED = new RegExp(
  `(?:([,;&(]|\\b(?:and|or|to)|${SECTION_WORD})\\n(?=(?:and |or )?\\(?\\d))|\\n(?=(?:,|and |or |& )[^\\n]{0,12}\\d)`,
  'gi'
);

/**
 * A law, a document with force of its own, or a guide with its publisher's name on it. Its sections
 * are never counted when they are tied to it.
 */
const PUBLISHER = String.raw`(?:WorkSafe|SafeWork|Safe Work|MBIE|EPA|manufacturer)`;
const LAW = String.raw`(?:Act|Regulations?|Codes? of Practice|legislation|contract|agreement|SDS|safety data sheets?|AS(?:\/NZS)? \d{4})`;
const STRONG = new RegExp(`\\b(?:${LAW}|${PUBLISHER})\\b`, 'i');
const NAMED_LAW = /\b(?:Act|Regulations?|Codes? of Practice|AS(?:\/NZS)? \d{4})$/i;
/** Any other source. The words are common, so the list must be tied to them directly. */
const SOURCE = String.raw`(?:${LAW}|Code|guides?|guidelines?|guidance|handbook|manual|form|checklist|policy|report|plan)`;
/** Words the standard uses about itself: "the standard", "the standard and reference guide". */
const THE_STANDARD = /\b(?:standards?|reference guide|IICRC)\b/i;

/** "... of the Act", "... in Safe Work Australia's guide". */
const SOURCE_AFTER = new RegExp(
  `^,? (?:of|in|from|under) ((?:[\\w'’&,()-]{1,24} ){0,10}?${SOURCE})\\b`,
  'i'
);
/** "The Act, section 19", "WHS Regulations 2011 (Qld) section 34", "the guide's section 2". */
const SOURCE_BEFORE = new RegExp(
  `((?:[\\w'’&-]{1,24} ){0,6}\\b${SOURCE})(?:'s|’s)?(?: (?:19|20)\\d{2})?(?: \\([A-Za-z]{2,4}\\))?[,:]? $`,
  'i'
);
/** "Under the Work Health and Safety Act, section 19 sets the duty and section 27 covers officers". */
const LAW_LEADS = new RegExp(
  `^\\W*(?:(?:Under|In|By|The)\\b )?((?:[\\w'’&-]{1,24} ){0,10}?${LAW})\\b(?: (?:19|20)\\d{2})?(?: \\([A-Za-z]{2,4}\\))?[,:]`,
  'i'
);
/** Nothing but a joiner between two lists: "section 2.1 of the guide, and section 3.1". */
const JUST_A_JOINER = /^[\s,;]*(?:(?:and|or|then|also|see|plus)\s*){0,3}$/i;

const SOURCE_AT_END = new RegExp(`${SOURCE}$`, 'i');
const NAME_WORD =
  /^(?:[A-Z0-9(&].*|the|this|that|your|its|a|an|our|of|and|for|at|model|public|safe|work|health|safety)$/;

/**
 * "the Work Health and Safety Act" and "the job form" name a source. "line with the contract" and
 * "full before signing the contract" only mention one: something else came between.
 */
function isName(phrase: string): boolean {
  const before = phrase.replace(SOURCE_AT_END, '').trim().split(' ').filter(Boolean);
  if (before.some((word) => /^(?:every|each|any|all)$/i.test(word))) return false;
  // One plain word may describe the source: "the hire agreement".
  return before.every((word, i) => NAME_WORD.test(word) || i === before.length - 1);
}

/** "duties under the Act" is the Act. "To meet the Act" is a sentence about something else. */
const afterPreposition = (phrase: string): string =>
  phrase.replace(/^.*\b(?:under|in|by|from|see|of|with|to) /i, '');

const isOtherSource = (found: RegExpMatchArray | null): boolean =>
  found !== null && !THE_STANDARD.test(found[1]);
const namesSource = (found: RegExpMatchArray | null): boolean =>
  isOtherSource(found) && isName(found?.[1] ?? '');

interface Sections {
  /** Judges the part on its own. */
  cites: number;
  /** Not attributed to a law or to another document. */
  own: number;
}

function sectionsIn(sentence: string): Sections {
  const lists = [...sentence.matchAll(SECTION_LIST)].map((m) => {
    const end = m.index + m[0].length;
    const after = sentence.slice(end, end + 320).match(SOURCE_AFTER);
    const before = sentence.slice(Math.max(0, m.index - 240), m.index).match(SOURCE_BEFORE);
    const followed = namesSource(after);
    const led = isOtherSource(before);
    const between = [...m[1].matchAll(RANGE)].reduce(
      (sum, [, , from, to]) => sum + Math.min(50, Math.max(0, Number(to) - Number(from) - 1)),
      0
    );
    return {
      start: m.index,
      // "section 2.1 of the guide": where the attribution ends, so a joined list can follow it.
      tail: followed ? end + (after?.[0].length ?? 0) : end,
      elsewhere: followed || led,
      // A contract or a form just before a list may be only a mention, so only a law is strong there.
      strong:
        (followed && STRONG.test(after?.[1] ?? '')) ||
        (led && NAMED_LAW.test(before?.[1] ?? '') && isName(afterPreposition(before?.[1] ?? ''))),
      all: between + countMatches(m[1], /\d+(?:\.\d+)*(?:[a-z]\b)?(?: ?\([a-z0-9]{1,3}\))*/gi),
      // Written like a clause of a standard ("4.2"). An Act is cited as "section 19".
      dotted: between + countMatches(m[1], /\d+(?:\.\d+)+/g),
    };
  });
  // A sentence that names the standard as well needs a person's eye, so nothing in it is excused.
  const named = namesStandard(sentence);
  const lawLeads = namesSource(sentence.slice(0, 320).match(LAW_LEADS));
  let cites = 0;
  let own = 0;
  lists.forEach((list, i) => {
    const previous = lists[i - 1];
    if (previous?.elsewhere && JUST_A_JOINER.test(sentence.slice(previous.tail, list.start))) {
      list.elsewhere = true;
      list.strong = previous.strong;
    }
    if (named || !(list.elsewhere || (lawLeads && list.dotted === 0))) {
      cites += list.all;
      own += list.all;
    } else if (!list.strong) {
      // "of the guide" could be the standard's own word for itself, so clause-style numbers still
      // count towards this part, though not towards the total.
      cites += list.dotted;
    }
  });
  return { cites, own };
}

interface Density {
  /** Judges the part on its own. */
  cites: number;
  /** What the part adds to the total over all parts. */
  spread: number;
  shalls: number;
}

/**
 * Signs of standard body text in one reading of one part. A list of sections attributed to a law or
 * to another document is not a sign. A law named in the next sentence excuses nothing.
 */
function densityOf(text: string, inColumns: number): Density {
  const joined = text.replace(WRAPPED, '$1 ');
  // Each number counts once: a deep number inside a section list is not a clause as well.
  const clauses = countClauses(joined.replace(SECTION_LIST, ' ; ')) + inColumns;
  let own = 0;
  let cites = 0;
  for (const sentence of joined.split(/(?<=[.!?]) (?=[A-Z§(])|\n/)) {
    const found = sectionsIn(sentence);
    own += found.own;
    cites += found.cites;
  }
  return {
    cites: clauses + cites,
    spread: clauses + own,
    shalls: countMatches(text, ORIGINAL.shall),
  };
}

interface ReadPart {
  part: ExcerptPart;
  /** The title and the text together, as typed. */
  text: string;
  named: boolean;
  length: number;
  density: Density;
  original: boolean;
}

function readPart(part: ExcerptPart): ReadPart {
  const text = [part.title, part.text].filter(Boolean).join('\n');
  const tables = visibleReadings(text).map(words);
  const readings = tables.map((t) => t.replace(/ ?\| ?/g, ' '));
  const titles = part.title ? visibleReadings(part.title).map((t) => oneLine(words(t))) : [];
  const densities = readings.map((reading, i) => densityOf(reading, columnNumbers(tables[i])));
  const highest = (sign: keyof Density) => Math.max(0, ...densities.map((d) => d[sign]));
  return {
    part,
    text,
    named:
      [...readings, ...visibleReadings(text, true).map(words)].some(namesStandard) ||
      titles.some((t) => NAME_IN_TITLE.test(t)),
    length: Math.max(0, ...readings.map((r) => r.length)),
    density: { cites: highest('cites'), spread: highest('spread'), shalls: highest('shalls') },
    original: [text, htmlToText(text), ...readings].some(originalMatch),
  };
}

export interface ExcerptScanOptions {
  /**
   * Text the parts came from, such as the original course. It can supply the name of the standard. It
   * is not scanned here, because it was checked before it was sent.
   */
  context?: ExcerptPart[];
  /**
   * False when the parts are separate messages, or the lessons and quizzes of a whole course, which may
   * each cite a section or two. Every part is then judged on its own signs.
   */
  addUp?: boolean;
}

/**
 * Scan the parts of ONE submission, draft or course. A standard named in any part (a title, a module
 * heading) counts for every part, so splitting the name from the copied text does not hide it.
 * The signs are counted for each part, then over all parts together, so spreading the copied text
 * out does not hide it either. Naming a standard on its own passes.
 */
export function scanRelatedForStandardExcerpts(
  parts: ExcerptPart[],
  { context = [], addUp = true }: ExcerptScanOptions = {}
): StandardExcerptHit[] {
  const read = parts.map(readPart);
  const flagged = new Set(read.filter((r) => r.original));

  const named = read.some((r) => r.named) || context.some((c) => readPart(c).named);
  // The length the parts would have if they were joined, so joining or splitting changes nothing.
  const length = read.reduce((sum, r) => sum + r.length, 0) + Math.max(0, read.length - 1);
  if (named) {
    const longEnough = (r: ReadPart) => (addUp ? length : r.length) >= MIN_LENGTH;
    for (const r of read) {
      if (longEnough(r) && (r.density.cites >= DENSE || r.density.shalls >= DENSE)) flagged.add(r);
    }
    if (addUp && flagged.size === 0 && length >= MIN_LENGTH) {
      // Spread thin: no part is dense, so name every part that carries a sign that added up.
      for (const sign of ['spread', 'shalls'] as const) {
        if (read.reduce((sum, r) => sum + r.density[sign], 0) < DENSE) continue;
        for (const r of read) if (r.density[sign] > 0) flagged.add(r);
      }
    }
  }

  return read
    .filter((r) => flagged.has(r))
    .map(({ part, text, density }) => ({
      where: part.where,
      reason:
        `Possible verbatim IICRC standard excerpt (${density.cites} clause/section citations and ` +
        `${density.shalls} normative "shall" clauses here, with an S-standard named). Standards are ` +
        'copyright-protected — reference them nominatively, never reproduce their text ' +
        '(CLAUDE.md § "IICRC standards IP + AI use").',
      sample: text.slice(0, 200),
    }));
}

/** The original matcher alone, for text that a model wrote in a chat and nobody pasted. */
export function matchesOriginalOnly(text: string): boolean {
  return originalMatch(text);
}

/**
 * Scan one text block. Returns a hit when the block names an IICRC standard and carries
 * standard-body cite density; null otherwise.
 */
export function scanTextForStandardExcerpt(
  text: string,
  where?: string
): StandardExcerptHit | null {
  return text ? (scanRelatedForStandardExcerpts([{ text, where }])[0] ?? null) : null;
}

/** Scan many unrelated text blocks at once. */
export function scanManyForStandardExcerpts(
  entries: Array<{ text: string; where?: string }>
): StandardExcerptHit[] {
  return entries.flatMap((e) => scanTextForStandardExcerpt(e.text, e.where) ?? []);
}
