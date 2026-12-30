import { describe, expect, it } from 'vitest';

import {
  scanManyForStandardExcerpts,
  scanRelatedForStandardExcerpts,
  scanTextForStandardExcerpt,
} from './standards-excerpt';

const PAD =
  'Water damage restoration work follows a structured assessment, drying and verification ' +
  'process across affected materials and assemblies in the built environment. ';

describe('scanTextForStandardExcerpt', () => {
  it('flags clause-numbered text that names an IICRC standard (cite-density)', () => {
    const text =
      PAD +
      'Per ANSI/IICRC S500 the restorer shall establish drying goals. See 12.3.4, 12.3.5 and ' +
      '10.6.2 for psychrometric requirements. The restorer shall document readings daily and ' +
      'shall verify the drying goal before demobilisation. ' +
      PAD;
    const hit = scanTextForStandardExcerpt(text, 'lesson-1');
    expect(hit).not.toBeNull();
    expect(hit?.where).toBe('lesson-1');
    expect(hit?.reason).toContain('verbatim');
  });

  it('flags Section-cited text with repeated normative shall language', () => {
    const text =
      PAD +
      'IICRC S520 Section 4.2 requires that the remediator shall contain the affected area, ' +
      'shall establish pressure differentials per Section 5.1, and shall verify by Section 7.3. ' +
      PAD;
    expect(scanTextForStandardExcerpt(text)).not.toBeNull();
  });

  it('allows a brief nominative reference to a standard', () => {
    const text =
      PAD +
      'This course is aligned to the principles of ANSI/IICRC S500:2021 as applied in the ' +
      'Australian regulatory context (Safe Work Australia, AS/NZS requirements). ' +
      PAD;
    expect(scanTextForStandardExcerpt(text)).toBeNull();
  });

  it('ignores clause-like numbering when no standard is mentioned', () => {
    const text =
      PAD +
      'Mix at 1.2.3 ratios and check gauges at 4.5.6 intervals; record 7.8.9 in the site log. ' +
      PAD;
    expect(scanTextForStandardExcerpt(text)).toBeNull();
  });

  it('ignores measurement decimals — they are not clause numbers', () => {
    const text =
      PAD +
      'Aligned to ANSI/IICRC S500. Use 2.5 m spacing, 1.5 L per m² and 3.5 air changes per hour ' +
      'when configuring drying equipment on a 230 V circuit. ' +
      PAD;
    expect(scanTextForStandardExcerpt(text)).toBeNull();
  });

  it('skips short blurbs entirely', () => {
    expect(
      scanTextForStandardExcerpt('IICRC S500 12.3.4 12.3.5 10.6.2 shall shall shall')
    ).toBeNull();
  });
});

describe('scanManyForStandardExcerpts', () => {
  it('aggregates hits with locators', () => {
    const bad =
      PAD +
      'ANSI/IICRC S500: the restorer shall inspect per 12.3.4, shall record per 12.3.5 and ' +
      'shall verify per 10.6.2. ' +
      PAD;
    const hits = scanManyForStandardExcerpts([
      { text: PAD, where: 'a' },
      { text: bad, where: 'b' },
    ]);
    expect(hits).toHaveLength(1);
    expect(hits[0].where).toBe('b');
  });
});

describe('scanRelatedForStandardExcerpts', () => {
  const FILL = 'Moisture is recorded at each point before the drying plan is agreed. '.repeat(3);
  const title = { text: 'Aligned to AS-IICRC S500:2025', where: 'title' };

  it('counts signs spread thinly over several parts', () => {
    const parts = [1, 2, 3].map((n) => ({
      text: `${FILL}The restorer shall record it. See 12.3.${n}.`,
      where: `lesson ${n}`,
    }));
    expect(scanRelatedForStandardExcerpts([title, ...parts]).map((h) => h.where)).toEqual([
      'lesson 1',
      'lesson 2',
      'lesson 3',
    ]);
    expect(scanRelatedForStandardExcerpts(parts)).toEqual([]);
  });

  it('lets a course that names a standard cite sections of an Act', () => {
    const act = {
      text: `${FILL}${FILL}Section 19 sets the primary duty, section 27 covers officers and section 28 covers workers.`,
      where: 'lesson 1',
    };
    expect(scanRelatedForStandardExcerpts([title, act])).toEqual([]);
  });

  it('lets a long course cite a public guide a few times in each lesson', () => {
    const cites = [1, 2, 3, 4].map((n) => ({
      text: `${FILL}${FILL}See section 2.${n} of the guide, and section 3.${n}.`,
      where: `lesson ${n}`,
    }));
    expect(scanRelatedForStandardExcerpts([title, ...cites])).toEqual([]);
  });

  it('still counts clause-style sections of the standard', () => {
    const cited = { text: `${FILL}${FILL}Section 4.2, Section 4.3 and § 12.3 apply.`, where: 'x' };
    expect(scanRelatedForStandardExcerpts([title, cited])).toHaveLength(1);
  });
});
