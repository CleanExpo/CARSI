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

  /** `n` of one sign, one to a part. Each sign has its own case, so losing either one fails. */
  const spread = (sign: (n: number) => string, count: number) =>
    Array.from({ length: count }, (_, i) => ({
      text: `${FILL}${sign(i + 1)}`,
      where: `lesson ${i + 1}`,
    }));

  it.each([
    ['clause numbers', (n: number) => `See 12.3.${n}.`],
    ['"shall" clauses', () => 'The restorer shall record it.'],
    ['clauses', (n: number) => `Clause 10.${n} sets this out.`],
    ['numbered sections', (n: number) => `Section ${n + 9} sets this out.`],
  ])('adds up %s over the parts: three are refused, two are not', (_, sign) => {
    const where = (n: number) =>
      scanRelatedForStandardExcerpts([title, ...spread(sign, n)]).map((h) => h.where);
    expect(where(3)).toEqual(['lesson 1', 'lesson 2', 'lesson 3']);
    expect(where(2)).toEqual([]);
    expect(scanRelatedForStandardExcerpts(spread(sign, 3))).toEqual([]);
  });

  it.each([
    ['S500:2025', true],
    ['S520-2024', true],
    ['AS-IICRC S500:2025', true],
    ['IICRC Standard S500', true],
    ['room S500', false],
    ['the S600 dehumidifier', false],
    ['Under s155 of the Act', false],
    ['Under s155 (2011) of the Act', false],
    ['Switch to S300 mode', false],
    ['Model no. S500', false],
    ['Unit S500', false],
    ['Suite S500', false],
    ['Under s 210 of the Act', false],
    ['Under s220 of the WHS Act', false],
    ['Dry the affected room. S500 says', true],
    ['Move the dehumidifier. S500 says', true],
    ['One room: S500 says', true],
    ['There is no S500 rule', true],
    ['IICRC\nS100', true],
    ['S900:2020', true],
    ['S210:2021', true],
    ['the S220', true],
    ['dehumidifier S500', false],
  ])('knows the standard when it is written as "%s"', (name, known) => {
    const body = `${FILL}${FILL}See 12.3.1, 12.3.2 and 12.3.3.`;
    const joined = scanTextForStandardExcerpt(`${name} ${body}`) !== null;
    const split = scanRelatedForStandardExcerpts([{ text: name }, { text: body }]).length > 0;
    expect([joined, split]).toEqual([known, known]);
    expect(scanTextForStandardExcerpt(`${name} ${FILL}${FILL}`)).toBeNull();
  });

  it('gives the same answer for text that is joined or split into three', () => {
    const texts = [10, 11, 12].map((n) => `${FILL}AS-IICRC S500:2025, Section ${n}, covers this.`);
    expect(scanTextForStandardExcerpt(texts.join('\n'))).not.toBeNull();
    expect(
      scanRelatedForStandardExcerpts(texts.map((text, i) => ({ text, where: `${i}` })))
    ).toHaveLength(3);
  });

  it('takes the name from the text the parts came from, without scanning that text', () => {
    const body = { text: `${FILL}${FILL}See 12.3.1, 12.3.2 and 12.3.3.`, where: 'x' };
    expect(scanRelatedForStandardExcerpts([body], { context: [title] })).toHaveLength(1);
    expect(scanRelatedForStandardExcerpts([{ text: FILL }], { context: [title, body] })).toEqual(
      []
    );
  });

  it('lets a course that names a standard cite sections of an Act', () => {
    const act = {
      text: `${FILL}${FILL}Under the Work Health and Safety Act, section 19 sets the primary duty, section 27 covers officers and section 28 covers workers.`,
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

  it.each([
    'S500 (2025)',
    'S500 2025',
    'S500, 2025',
    'S500/2025',
    'S-500:2025',
    'IICRC Std S500',
    'the S500 standard',
    'aligned to S520',
    'S500',
    '(S500)',
    'S500 says',
    'the S100',
    'S100, 2021',
    'aligned to S300',
    'S600 section',
    'the S760',
    'aligned to s500',
    'the S\u00a0500',
    'S500, 5th edition',
    'the 2025 S500',
    'the ANSI S500',
    'S500 [2025]',
  ])('knows the standard when it is written as %s', (name) => {
    const body = `${FILL}${FILL}See 12.3.1, 12.3.2 and 12.3.3.`;
    expect(scanTextForStandardExcerpt(`${name} ${body}`)).not.toBeNull();
    expect(scanRelatedForStandardExcerpts([{ text: name }, { text: body }])).toHaveLength(1);
  });

  it.each(['the building code', 'this guide', 'WorkSafe'])(
    'is not switched off by a mention of %s beside the copied sections',
    (other) => {
      const texts = [10, 11, 12].map(
        (n) => `${FILL}Follow ${other}. Section ${n} [1${n}] sets this out.`
      );
      const parts = texts.map((text, i) => ({ text, where: `${i}` }));
      expect(scanRelatedForStandardExcerpts([title, ...parts])).toHaveLength(3);
      expect(scanRelatedForStandardExcerpts([title, { text: texts.join(' ') }])).toHaveLength(1);
    }
  );

  it('counts every section in a list, and no measurements', () => {
    const list = (text: string) =>
      scanRelatedForStandardExcerpts([title, { text: `${FILL}${FILL}${text}` }]).length;
    for (const cites of [
      'Sections 10.2, 10.3 and 10.4',
      'Sections 10.2, 10.3,\nor 10.4',
      'Secs. 10.2 & 10.3 & 10.4',
      '§ 10.2; 10.3; 10.4',
      'clauses 10.2(a),10.3(b),10.4(c)',
      'Sections 10, 11 and 12',
    ]) {
      expect(list(`See ${cites}.`), cites).toBe(1);
    }
    expect(list('See clause 4, clause 5 and clause 6 of the hire agreement.')).toBe(0);
    expect(list('The rooms are 10.2, 10.3 and 10.4 m long.')).toBe(0);
    expect(list('Readings fell from 16.5, 14.2 and 12.8 to 11.1.')).toBe(0);
  });

  it('starts a new sentence on each line, so a guide on the line above excuses nothing', () => {
    const parts = [
      `${FILL}${FILL}Use the guide\n1. see section 10.1\n2. see section 11.1`,
      'Use the guide\n(a) see section 12.1\n(b) see section 13.1',
    ].map((text, i) => ({ text, where: `${i}` }));
    expect(scanRelatedForStandardExcerpts([title, ...parts])).toHaveLength(2);
    const whole = `${FILL}${FILL}Read the guide\n(a) Section 10\n(b) Section 11\n(c) Section 12`;
    expect(scanRelatedForStandardExcerpts([title, { text: whole }])).toHaveLength(1);
  });

  it('names both parts when neither has a label', () => {
    const dense = { text: `${FILL}${FILL}See 12.3.1, 12.3.2 and 12.3.3.` };
    expect(scanRelatedForStandardExcerpts([title, dense, { ...dense }])).toHaveLength(2);
  });

  it('names only the parts that carry the sign that added up', () => {
    const parts = [
      ...spread((n) => `See 12.3.${n}.`, 3),
      { text: `${FILL}It shall be so.`, where: 'one shall' },
    ];
    expect(scanRelatedForStandardExcerpts([title, ...parts]).map((h) => h.where)).toEqual([
      'lesson 1',
      'lesson 2',
      'lesson 3',
    ]);
  });

  it('gives the same answer either side of 280 characters', () => {
    const signs = 'S500:2025. See 12.3.1, 12.3.2 and 12.3.3. ';
    for (const length of [278, 279, 280, 281]) {
      const text = signs + 'x'.repeat(length - signs.length);
      const [a, b] = [text.slice(0, 100), text.slice(101)];
      const whole = `${a}\n${b}`;
      expect(whole).toHaveLength(length);
      const joined = scanTextForStandardExcerpt(whole) !== null;
      const split = scanRelatedForStandardExcerpts([{ text: a }, { text: b }]).length > 0;
      expect([joined, split], `${length}`).toEqual([length >= 280, length >= 280]);
    }
  });

  it('can judge separate messages one at a time', () => {
    const parts = [title, ...spread((n) => `See 12.3.${n}.`, 3)];
    expect(scanRelatedForStandardExcerpts(parts, { addUp: false })).toEqual([]);
    const dense = { text: `${FILL}${FILL}See 12.3.1, 12.3.2 and 12.3.3.`, where: 'x' };
    expect(scanRelatedForStandardExcerpts([title, dense], { addUp: false })).toHaveLength(1);
  });

  it('never loses what the original matcher caught', () => {
    const pad = 'Plain words about drying a room and writing it down. '.repeat(6);
    const names = [
      'IICRC S500',
      'IICRC\nS500',
      'IICRC  S -500',
      'IICRC/S500',
      'IICRCS500',
      'ANSI/IICRC',
    ];
    const signs = [
      'Section 4, Section 5, Section 6.',
      '§ 4.1 § 4.2 § 4.3',
      '12.3.1 12.3.2 12.3.3',
      'It shall. It shall. It shall.',
      'Under the Act, Section 19, Section 27 and Section 28.',
      'Section 12.3.1 and Section 12.3.2.',
    ];
    for (const name of names) {
      for (const sign of signs) {
        expect(
          scanTextForStandardExcerpt(`${name}. ${pad}${sign}`),
          `${name} / ${sign}`
        ).not.toBeNull();
      }
    }
  });

  it('lets a safety data sheet be read section by section', () => {
    const sds = `${FILL}${FILL}Read sections 2, 4, 8 and 11 of the safety data sheet.`;
    expect(scanRelatedForStandardExcerpts([title, { text: sds }])).toEqual([]);
  });

  // Ten times the text may take about ten times as long, never a hundred times. A limit in
  // milliseconds failed on a busy machine, so the two sizes are compared instead.
  it.each([
    ['a list', '10.2, '],
    ['blank lines', '\n'],
    ['blank lines with spaces', '\r\n '],
    ['spaces', ' '],
    ['wrapped commas', ',\n'],
    ['section words', 'Section '],
    ['open tags', '<b '],
    ['open comments', '<!--'],
    ['open scripts', '<script'],
    ['open drawings', ' d="'],
    ['entities', '&amp;'],
    ['less than signs', '<'],
    ['brackets', ']('],
    ['numbers with spaces', '1 . '],
    ['words that lead to a source', 'the of '],
    ['law names', 'Act 2001 (Cth), '],
    ['codes', 'S500 '],
    ['cited sections of an Act', 'section 19 of the '],
  ])('stays quick on very long text: %s', (_, piece) => {
    const time = (length: number) => {
      const text = `IICRC S500 Section ${piece.repeat(Math.floor(length / piece.length))}`;
      return Math.min(
        ...[1, 2, 3].map(() => {
          const started = performance.now();
          scanTextForStandardExcerpt(text);
          scanRelatedForStandardExcerpts([{ text }]);
          return performance.now() - started;
        })
      );
    };
    time(6_000);
    expect(time(240_000)).toBeLessThan(Math.max(time(24_000), 1) * 40);
  });
});
