/** What a person can read in a field of an AI draft, whether it was written as plain text or HTML. */
import { defaultTreeAdapter, parseFragment, type DefaultTreeAdapterTypes } from 'parse5';

/** Elements that sit inside a line. Every other element starts and ends a line of its own. */
const INLINE = new Set(
  'a abbr b bdi bdo cite code data dfn em font i ins kbd mark q s samp small span strong sub sup time u var wbr'.split(
    ' '
  )
);
/** Other elements a course field may hold. */
const BLOCK =
  'address article aside audio blockquote body br button caption col colgroup dd details div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr html iframe img input label legend li link main meta nav ol option p picture pre section select source summary svg table tbody td textarea tfoot th thead tr ul video'.split(
    ' '
  );
/** Elements whose contents are not shown. */
const NOT_SHOWN = new Set(['head', 'noscript', 'script', 'style', 'template', 'title']);

/** A "less than" sign that starts no known tag is a sign: "RH<x" is shown whole. */
const PLAIN_SIGN = new RegExp(
  `<(?!!--|/?(?:${[...INLINE, ...BLOCK, ...NOT_SHOWN].join('|')})(?:[\\s/>]|$))`,
  'gi'
);

const RAISED: Record<string, string> = Object.fromEntries(
  [...'⁰¹²³⁴⁵⁶⁷⁸⁹'].map((raised, figure) => [String(figure), raised])
);

function read(html: string): string {
  let shown = '';
  // A list of what is still to be read, not a function that calls itself: a field can be nested deeply.
  const left: Array<{ node: DefaultTreeAdapterTypes.Node; raised: boolean } | '\n'> = [
    { node: parseFragment(html.replace(PLAIN_SIGN, '&lt;')), raised: false },
  ];
  for (let next = left.pop(); next; next = left.pop()) {
    if (next === '\n') {
      shown += next;
      continue;
    }
    const { node, raised } = next;
    if (defaultTreeAdapter.isTextNode(node)) {
      // A raised figure stays raised, so 10 m<sup>2</sup> is not read as 10 m2.
      shown += raised ? node.value.replace(/\d/g, (figure) => RAISED[figure]) : node.value;
      continue;
    }
    if (!('childNodes' in node)) continue;
    const name = 'tagName' in node ? node.tagName : '';
    if (NOT_SHOWN.has(name)) continue;
    const ownLine = name !== '' && !INLINE.has(name);
    if (ownLine) {
      shown += '\n';
      left.push('\n');
    }
    for (const child of [...node.childNodes].reverse()) {
      left.push({ node: child, raised: raised || name === 'sup' });
    }
  }
  return shown;
}

/** The field as it is shown: tags gone, entities decoded, hidden characters and spare spaces gone. */
export function visibleText(raw: string): string {
  return read(raw)
    .normalize('NFC')
    .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n\s*/g, '\n')
    .trim();
}

/** The same text with one way of writing each letter, space and dash, for matching words. */
export function matchableText(raw: string): string {
  return (
    visibleText(raw)
      // A raised figure is a footnote mark or a unit, never part of the number before it.
      .replace(/[\u00b2\u00b3\u00b9\u2070-\u207f]/g, ' ')
      .normalize('NFKC')
      .replace(/[\u2010-\u2015\u2212\ufe58\ufe63]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
  );
}
