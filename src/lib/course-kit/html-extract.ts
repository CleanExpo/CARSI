/**
 * Deterministic HTML extractors for the course-asset-kit engine (GP-488).
 *
 * These are the load-bearing, extractive-ONLY primitives that turn a lesson's
 * delivered `contentBody` HTML into the raw material for scaffolds. They pull
 * text that ALREADY EXISTS in the lesson; they never generate, summarise or
 * invent. Everything downstream (cards, slides, briefs) is assembled from what
 * these return, so a scaffold can only ever contain delivered content or empty
 * fields.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  sbquo: '‚',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  sect: '§',
  para: '¶',
  shy: '\u00ad',
  ensp: '\u2002',
  emsp: '\u2003',
  emsp13: '\u2004',
  emsp14: '\u2005',
  numsp: '\u2007',
  puncsp: '\u2008',
  thinsp: '\u2009',
  hairsp: '\u200a',
  zwnj: '\u200c',
  zwj: '\u200d',
  lrm: '\u200e',
  rlm: '\u200f',
  NoBreak: '\u2060',
  hyphen: '\u2010',
  dash: '\u2010',
  horbar: '\u2015',
  minus: '−',
  plus: '+',
  Tab: '\t',
  NewLine: '\n',
  period: '.',
  comma: ',',
  colon: ':',
  semi: ';',
  num: '#',
  sol: '/',
  bsol: '\\',
  lowbar: '_',
  ast: '*',
  lpar: '(',
  rpar: ')',
  lsqb: '[',
  lbrack: '[',
  rsqb: ']',
  rbrack: ']',
  excl: '!',
  quest: '?',
  middot: '·',
  bull: '•',
  deg: '°',
  micro: 'µ',
  rho: 'ρ',
  plusmn: '±',
  times: '×',
  divide: '÷',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  sup1: '¹',
  sup2: '²',
  sup3: '³',
  sub2: '₂',
  le: '≤',
  ge: '≥',
  ne: '≠',
  asymp: '≈',
  larr: '←',
  rarr: '→',
  harr: '↔',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  cent: '¢',
  eacute: 'é',
  egrave: 'è',
  agrave: 'à',
  aacute: 'á',
  ouml: 'ö',
  uuml: 'ü',
  auml: 'ä',
  ntilde: 'ñ',
  ccedil: 'ç',
  amacr: 'ā',
  emacr: 'ē',
  imacr: 'ī',
  omacr: 'ō',
  umacr: 'ū',
};

/** The character with this number, or the replacement character a browser shows when there is none. */
function character(code: number): string {
  const real = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
  return real ? String.fromCodePoint(code) : '\uFFFD';
}

/** Decode the HTML entities that appear in CARSI lessons or in text pasted from a web page or an editor. */
export function decodeEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, dec: string) => character(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => character(parseInt(hex, 16)))
    // A browser also reads these few without their semicolon.
    .replace(/&(nbsp|sect|shy)(?![a-zA-Z=;])/g, '&$1;')
    .replace(/&([a-zA-Z]+[0-9]{0,2});/g, (whole, name: string) =>
      Object.hasOwn(NAMED_ENTITIES, name) ? NAMED_ENTITIES[name] : whole
    );
}

/**
 * Tags that only style the words around them: a browser shows `Wa<b>ter</b>` as one word. `sub`
 * and `sup` are left out, so a footnote number stays apart from the word before it.
 */
const INLINE_TAGS = new Set(
  'a abbr b bdi bdo cite code del dfn em font i ins kbd label mark q s samp small span strong time u var wbr'.split(
    ' '
  )
);

interface Tag {
  name: string;
  attributes: Array<{ name: string; value: string }>;
  start: number;
  end: number;
}

/**
 * Every tag in order, read the way a browser reads it: a `>` inside a quoted value does not end the
 * tag. The text is read once from left to right, so a broken tag cannot make it slow. A tag that
 * never closes ends the list, because a browser shows nothing after it.
 */
function* readTags(html: string): Generator<Tag> {
  const open = /<\/?([a-z][^\s/>]*)/gi;
  const attribute =
    /[\s/]*(?:([^\s/>][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|((?!["'])[^\s>]*)))?)?/y;
  for (let m = open.exec(html); m !== null; m = open.exec(html)) {
    const attributes: Tag['attributes'] = [];
    let at = open.lastIndex;
    while (at < html.length && html[at] !== '>') {
      attribute.lastIndex = at;
      const a = attribute.exec(html);
      if (a === null || a[0] === '') return;
      if (a[1]) attributes.push({ name: a[1].toLowerCase(), value: a[2] ?? a[3] ?? a[4] ?? '' });
      at = attribute.lastIndex;
    }
    if (at >= html.length) return;
    open.lastIndex = at + 1;
    yield { name: m[1].toLowerCase(), attributes, start: m.index, end: at + 1 };
  }
}

/** Remove everything from `open` to `close`. Read once from left to right, so a missing end is not slow. */
function dropBetween(html: string, open: RegExp, close: (opened: string) => string, put: string) {
  // Only A to Z: changing other letters can change the length of the text.
  const lower = html.replace(/[A-Z]+/g, (capitals) => capitals.toLowerCase());
  let out = '';
  let from = 0;
  const missing = new Set<string>();
  for (const m of lower.matchAll(open)) {
    const end = close(m[0]);
    if (m.index < from || missing.has(end)) continue;
    const at = lower.indexOf(end, m.index + m[0].length);
    if (at < 0) {
      missing.add(end);
      continue;
    }
    out += html.slice(from, m.index) + put;
    from = at + end.length;
  }
  return out + html.slice(from);
}

/** How many columns or rows a cell covers, kept small because the page author chooses it. */
function span(tag: Tag, name: string): number {
  const value = Number(tag.attributes.find((a) => a.name === name)?.value);
  return Number.isInteger(value) && value > 1 ? Math.min(value, 50) : 1;
}

/**
 * The words a browser shows, with `gap` wherever a block of text ends. Entities are decoded once.
 * `cellGap`, when given, goes between the cells of a table row, and a row stays on one line.
 * `headings` puts a heading inside a cell on a line of its own.
 */
function shownText(html: string, gap: string, cellGap?: string, headings = false): string {
  let source = dropBetween(html, /<(?:script|style)/g, (opened) => `</${opened.slice(1)}>`, ' ');
  // A comment shows nothing, not even a space.
  source = dropBetween(source, /<!--/g, () => '-->', '').replace(/<[!?][^<>]*>/g, ' ');
  let text = '';
  let from = 0;
  let inCell = false;
  // A cell that spans rows or columns keeps its place, so later cells stay in their own column.
  let column = 0;
  let width = 1;
  let covered: number[] = [];
  const openCell = (tag: Tag): string => {
    let skipped = '';
    for (; covered[column] > 0; column += 1) {
      covered[column] -= 1;
      skipped += cellGap;
    }
    width = span(tag, 'colspan');
    const rows = span(tag, 'rowspan');
    for (let i = 0; i < width; i += 1) covered[column + i] = rows - 1;
    column += width;
    return skipped;
  };
  const between = (tag: Tag): string => {
    if (INLINE_TAGS.has(tag.name)) return '';
    if (cellGap === undefined) return gap;
    const isCell = tag.name === 'td' || tag.name === 'th';
    if (isCell || tag.name === 'tr' || tag.name === 'table') {
      const ends = source[tag.start + 1] === '/';
      // `</td>` may be left out, so a new cell ends the one before it.
      const closing = isCell && (ends || inCell) ? cellGap.repeat(width) : '';
      inCell = isCell && !ends;
      if (inCell) return `${closing} ${openCell(tag)}`;
      if (tag.name === 'table') covered = [];
      if (tag.name === 'tr' && !ends) {
        covered = covered.map((rows, i) => (i >= column && rows > 0 ? rows - 1 : rows));
        column = 0;
      }
      return isCell ? closing : gap;
    }
    return inCell && !(headings && /^h[1-6]$/.test(tag.name)) ? ' ' : gap;
  };
  for (const tag of readTags(source)) {
    // Turn block boundaries into a gap so words don't glue together.
    text += source.slice(from, tag.start) + between(tag);
    from = tag.end;
  }
  return decodeEntities(text + source.slice(from));
}

/** Strip all tags, decode entities and collapse whitespace to a single line. */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  return shownText(html, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Like `htmlToText`, but each block of text (a paragraph, a list item, a table row) is a line. With
 * `headings` on, a heading inside a table cell is a line of its own too.
 */
export function htmlToLines(html: string, headings = false): string {
  let hasBlocks = false;
  for (const tag of readTags(html)) {
    if (!INLINE_TAGS.has(tag.name)) {
      hasBlocks = true;
      break;
    }
  }
  // Inside blocks a browser shows a typed line break as a space.
  return shownText(hasBlocks ? html.replace(/[\r\n]+/g, ' ') : html, '\n', ' | ', headings);
}

const LABELS = new Set(['alt', 'title', 'aria-label']);
const LINKS = new Set(['href', 'src']);

/**
 * Text a learner meets outside the words on the page: descriptions of pictures (`alt`), hover and
 * screen-reader labels, and where links and media point.
 */
export function extractAttributes(html: string | null | undefined): {
  labels: string[];
  links: string[];
} {
  const labels: string[] = [];
  const links: string[] = [];
  for (const tag of readTags(html ?? '')) {
    for (const { name, value } of tag.attributes) {
      const list = LABELS.has(name) ? labels : LINKS.has(name) ? links : null;
      const text = list && decodeEntities(value).trim();
      if (text) list.push(text);
    }
  }
  return { labels, links };
}

/** Extract the inner text of every element matching a tag name. */
function extractByTag(html: string | null | undefined, tag: string): string[] {
  if (!html) return [];
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'gi');
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const text = htmlToText(m[1]);
    if (text) out.push(text);
  }
  return out;
}

/** Heading elements (h1–h6) in document order, with their level. */
export function extractHeadings(html: string | null | undefined): Array<{ level: number; text: string }> {
  if (!html) return [];
  const re = /<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  const out: Array<{ level: number; text: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const text = htmlToText(m[2]);
    if (text) out.push({ level: Number(m[1]), text });
  }
  return out;
}

/** `<li>` items in document order. */
export function extractListItems(html: string | null | undefined): string[] {
  return extractByTag(html, 'li');
}

/** `<p>` paragraphs in document order. */
export function extractParagraphs(html: string | null | undefined): string[] {
  return extractByTag(html, 'p');
}

/** `<blockquote>` callouts in document order. */
export function extractBlockquotes(html: string | null | undefined): string[] {
  return extractByTag(html, 'blockquote');
}

/**
 * Split plain text into sentences. Deterministic and intentionally simple:
 * splits on `.`, `!`, `?` followed by whitespace. Used to lift short bullet-
 * sized statements out of dense paragraphs without inventing anything.
 */
export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Extract the "key statements" from a lesson body — the extractive backbone of
 * flashcards. These are the list items and blockquotes (the deliberately-set-
 * apart, atomic statements an author already wrote), de-duplicated in order.
 */
export function extractKeyStatements(html: string | null | undefined): string[] {
  const statements = [...extractListItems(html), ...extractBlockquotes(html)];
  return dedupe(statements);
}

/**
 * Extract slide bullets from a lesson body: list items first (already atomic),
 * then, if there are none, the first sentence of each paragraph. Capped so a
 * scaffold slide stays a slide, not a wall of text.
 */
export function extractBullets(html: string | null | undefined, max = 6): string[] {
  const listItems = extractListItems(html);
  const source = listItems.length > 0 ? listItems : extractParagraphs(html).map((p) => splitSentences(p)[0] ?? p);
  return dedupe(source.filter(Boolean)).slice(0, max);
}

function dedupe(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}
