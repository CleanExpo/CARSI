import { describe, expect, it } from 'vitest';

import { matchableText, visibleText } from './visible-text';

describe('visibleText', () => {
  it.each([
    ['<p>One&nbsp;&nbsp;two</p><p>three</p>', 'One two\nthree'],
    ['Wa<b>ter</b>', 'Water'],
    ['<!-- hidden -->shown<script>no()</script>', 'shown'],
    ['<p>&nbsp;</p>', ''],
    ['one\u200b\u00ad', 'one'],
    ['Below 5 < 6 &AMP; 7', 'Below 5 < 6 & 7'],
    ['RH<x and RH<y', 'RH<x and RH<y'],
    ['<style>p{}</style><noscript>no</noscript>e\u0301', '\u00e9'],
    ['10 m&#XB2;', '10 m²'],
    ['10 m<sup>2</sup>', '10 m²'],
    ['<table><tr><td>One</td><td>Two</td></tr></table>', 'One\nTwo'],
  ])('reads %s', (raw, shown) => expect(visibleText(raw)).toBe(shown));

  it('reads a very deeply nested field', () => {
    expect(visibleText(`${'<div>'.repeat(20_000)}deep`)).toBe('deep');
  });
});

describe('matchableText', () => {
  it.each([
    ['a \u2013 b\u00a0\u2009c', 'a - b c'],
    ['<p>One</p><p>two</p>', 'One two'],
    ['S500:2021<sup>1</sup>.', 'S500:2021 .'],
    ['\uff33500', 'S500'],
  ])('reads %s', (raw, text) => expect(matchableText(raw)).toBe(text));
});
