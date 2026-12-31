import { describe, expect, it } from 'vitest';

import { scanTextForStandardExcerpt } from './standards-excerpt';
import { tidyText, visibleReadings, visibleText } from './visible-text';

describe('visibleText', () => {
  it.each([
    ['<p>One&nbsp;&nbsp;two</p><p>three</p>', 'One two\nthree'],
    ['Wa<b>ter</b>', 'Water'],
    ['a \u2013 b\u00a0\u2009c', 'a - b c'],
    ['<!-- hidden -->shown<script>no()</script>', 'shown'],
    ['<p>&nbsp;</p>', ''],
  ])('reads %s', (raw, shown) => expect(visibleText(raw)).toBe(shown));

  it('keeps a footnote mark apart from the number before it', () => {
    expect(tidyText('4.1\u00b2')).toBe('4.1');
  });
});

describe('visibleReadings', () => {
  it('reads plain text once', () =>
    expect(visibleReadings('Plain words')).toEqual(['Plain words']));
  it('decodes text that was encoded twice', () => {
    expect(visibleReadings('a&amp;nbsp;b')).toContain('a b');
  });
  it('keeps words that only look like a tag', () => {
    expect(visibleReadings('Below <x words> here').some((r) => r.includes('x words'))).toBe(true);
  });
  it('is empty for a blank field', () => expect(visibleReadings(' \n')).toEqual([]));
});

describe('what a picture says and how it is drawn', () => {
  const fill = 'Write the reading down beside the time and the place it was taken. '.repeat(5);
  it('reads the description of a picture', () => {
    const picture = '<img src="a.svg" alt="Section&nbsp;4.1, Section&nbsp;4.2, Section&nbsp;4.3">';
    expect(scanTextForStandardExcerpt(`<p>S500:2025 ${fill}</p>${picture}`)).not.toBeNull();
  });
  it('adds the description to the words around the picture', () => {
    const mixed = 'Section <b>4.1</b>. <img src="a.svg" alt="Section 4.2, Section 4.3">';
    expect(scanTextForStandardExcerpt(`<p>S500:2025 ${fill}${mixed}</p>`)).not.toBeNull();
  });
  it('does not read drawing data as clause numbers', () => {
    const drawing = '<svg><path d="M12.3.1 12.3.2 12.3.3 12.3.4"/></svg>';
    expect(scanTextForStandardExcerpt(`<p>S500:2025 ${fill}</p>${drawing}`)).toBeNull();
  });
});
