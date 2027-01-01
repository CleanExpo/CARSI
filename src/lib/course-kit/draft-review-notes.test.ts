import { describe, expect, it } from 'vitest';

import { draftReviewNotes, hasUsableAnswer, type ReviewableQuestion } from './draft-review-notes';

const q = (options: string[], correct_index: number): ReviewableQuestion => ({
  question: 'What comes first?',
  options,
  correct_index,
});

const draft = (
  questions: ReviewableQuestion[],
  content = 'In New Zealand the duty is the same.'
) => ({
  modules: [
    {
      name: 'Module',
      description: 'About it',
      lessons: [{ title: 'Lesson', content, key_takeaways: [], quiz_questions: questions }],
    },
  ],
});

const even = [0, 1, 2, 3].map((i) => q(['aaaa', 'bbbb', 'cccc', 'dddd'], i));

describe('draftReviewNotes', () => {
  it('leaves only the standing human-check note on a balanced draft', () => {
    const notes = draftReviewNotes(draft(even));
    expect(notes).toHaveLength(1);
    expect(notes[0]).toContain('no person has checked it');
  });

  it('flags a right answer that is usually the longest', () => {
    const long = [0, 1, 2, 3].map((i) =>
      q(
        ['a', 'b', 'c', 'd'].map((o, n) => (n === i ? `${o} much longer` : o)),
        i
      )
    );
    expect(draftReviewNotes(draft(long)).join('\n')).toContain('longest option in 4 of 4');
  });

  it('flags a right answer that never moves', () => {
    const fixed = even.map((x) => ({ ...x, correct_index: 2 }));
    expect(draftReviewNotes(draft(fixed)).join('\n')).toContain('same position');
  });

  it('leaves unusable questions out of the answer pattern counts and totals', () => {
    const broken = [q(['a', 'a much longer option'], 7), q(['same', 'same'], 2), q(['x', ''], 2)];
    const notes = draftReviewNotes(
      draft([...even.map((x) => ({ ...x, correct_index: 2 })), ...broken])
    ).join('\n');
    expect(notes).toContain('same position in 4 of 4 usable questions');
    const long = [0, 1, 2, 3].map((i) =>
      q(
        ['a', 'b', 'c', 'd'].map((o, n) => (n === i ? `${o} much longer` : o)),
        i
      )
    );
    expect(draftReviewNotes(draft([...long, ...broken])).join('\n')).toContain(
      'longest option in 4 of 4 usable questions'
    );
  });

  it('does not judge a pattern when too few questions are usable', () => {
    const three = even.slice(0, 3).map((x) => ({ ...x, correct_index: 0 }));
    const notes = draftReviewNotes(draft([...three, q(['a', 'b'], 9)])).join('\n');
    expect(notes).not.toContain('same position');
  });

  it('flags right answers that only alternate between two positions', () => {
    const two = [...even, ...even].map((x, i) => ({ ...x, correct_index: i % 2 }));
    expect(draftReviewNotes(draft(two)).join('\n')).toContain('only ever sits in 2 positions');
  });

  it('does not mistake a trade licence for a credit claim', () => {
    expect(draftReviewNotes(draft(even, 'NZ too. Call a certified electrician.'))).toHaveLength(1);
  });

  it('flags the old S500 edition, but not the current one', () => {
    const nz = ' New Zealand too.';
    expect(draftReviewNotes(draft(even, `ANSI/IICRC S500:2021.${nz}`)).join('\n')).toContain(
      'old edition'
    );
    expect(draftReviewNotes(draft(even, `AS-IICRC S500:2025.${nz}`))).toHaveLength(1);
  });

  it('flags a right answer that is nearly always in one position', () => {
    const most = [...even, ...even].map((x, i) => ({ ...x, correct_index: i === 0 ? 1 : 0 }));
    expect(draftReviewNotes(draft(most)).join('\n')).toContain('7 of 8');
  });

  it.each([
    'S500-2021',
    'S500\u20132021',
    'S500 (2021)',
    'S500, 2021',
    'S500 2015 edition',
    'S500, fourth edition',
    'S500 (5th edition)',
    'the 2021 edition of S500',
    'the 2021 S500',
    'the fifth edition of ANSI/IICRC S500',
    'S500 version 2021',
    'S500, published in 2021',
    'S500:21',
    'S500:<b>2021</b>',
    'S500&nbsp;:&nbsp;2021',
    'S500&#X3A;2021',
    'S500:2021<sup>1</sup>',
    '2021 ANSI/IICRC S500',
    'IICRC 2021 S500',
  ])('flags the old edition in %s', (c) => {
    expect(draftReviewNotes(draft(even, `NZ too. See ${c}.`)).join('\n')).toContain('old edition');
  });

  it.each(['ANSI/IICRC S500:2025', 'ANSI/IICRC S500'])('names the wrong prefix in %s', (c) => {
    const notes = draftReviewNotes(draft(even, `NZ too. See ${c}.`)).join('\n');
    expect(notes).toContain('wrong prefix');
    expect(notes).not.toContain('old edition');
  });

  it.each([
    'S500:2025, updated from 2021',
    'S500 guides a 500 mL sample',
    'S500:2025 (2025)',
    'S500 2000 mm away',
  ])('does not mistake %s for an old edition', (c) => {
    expect(draftReviewNotes(draft(even, `NZ too. AS-IICRC ${c}.`))).toHaveLength(1);
  });

  it('never suggests that an approval makes banned wording acceptable', () => {
    const notes = draftReviewNotes(draft(even, 'NZ too. An accredited course.')).join('\n');
    expect(notes).toContain('never allowed, even on an approved course');
    expect(notes).not.toMatch(/unless|if the approval/i);
  });

  it.each(['Pay by credit card.', 'The insurer issued a credit note.', 'Work is done on credit.'])(
    'does not mistake everyday credit for a claim: %s',
    (c) => expect(draftReviewNotes(draft(even, `NZ too. ${c}`))).toHaveLength(1)
  );

  it('names a discipline code', () => {
    expect(draftReviewNotes(draft(even, 'NZ too. Ask about WRT first.')).join('\n')).toContain(
      'discipline code'
    );
  });

  it('leaves an everyday abbreviation alone unless it is beside the IICRC name', () => {
    const notes = (c: string) => draftReviewNotes(draft(even, `NZ too. ${c}`)).join('\n');
    expect(notes('Send a request for information (RFI) to the insurer.')).not.toContain(
      'discipline code'
    );
    expect(notes('The IICRC also has its own RFI.')).toContain('discipline code');
  });

  it('measures an option as it is shown, not by its hidden spaces', () => {
    const padded = even.map((q) => ({
      ...q,
      options: q.options.map((o, i) =>
        i === q.correct_index ? 'The longest answer of them all' : `${o}${' '.repeat(40)}x`
      ),
    }));
    expect(draftReviewNotes(draft(padded, 'NZ too.')).join('\n')).toMatch(/longest/i);
  });

  it('does not mistake an asbestos assessor for a credit claim', () => {
    expect(
      draftReviewNotes(draft(even, 'NZ too. Call a certified asbestos assessor.'))
    ).toHaveLength(1);
  });

  it.each([
    'Follow AS-IICRC S500:2025 and have a licensed electrician isolate the power.',
    'Work to AS-IICRC S500:2025 and list the recognised hazards.',
    'Follow AS-IICRC S500:2025 and use a certified electrician.',
    'Under AS-IICRC S500:2025 only an authorised person enters.',
    'Send it to a NATA-accredited laboratory.',
    'Send it to an accredited testing laboratory.',
    'Call a certified asbestos removalist.',
    'Call a licensed trade contractor.',
    'This module covers chemicals approved by the APVMA.',
    'S500 took 2000 litres.',
    'S500 2000 litres.',
  ])('leaves ordinary safety wording alone: %s', (c) => {
    expect(draftReviewNotes(draft(even, `NZ too. ${c}`))).toHaveLength(1);
  });

  it('quotes the words it doubts', () => {
    expect(draftReviewNotes(draft(even, 'NZ too. Worth 2 CEUs.')).join('\n')).toContain('"CEUs"');
  });

  it.each([
    ['the module description', (d: ReturnType<typeof draft>) => (d.modules[0].description = 'CEU')],
    [
      'a key takeaway',
      (d: ReturnType<typeof draft>) =>
        ((d.modules[0].lessons[0].key_takeaways as string[]) = ['CEU']),
    ],
    [
      'a question',
      (d: ReturnType<typeof draft>) =>
        (d.modules[0].lessons[0].quiz_questions[0].question = 'CEU?'),
    ],
    [
      'an option',
      (d: ReturnType<typeof draft>) =>
        (d.modules[0].lessons[0].quiz_questions[0].options[3] = 'CEU'),
    ],
  ])('reads %s', (_, plant) => {
    const d = draft(structuredClone(even));
    plant(d);
    expect(draftReviewNotes(d).join('\n')).toContain('"CEU"');
  });

  it('names a blank description and takeaway, and an untitled lesson with no quiz', () => {
    const d = draft([]);
    d.modules[0].description = '';
    d.modules[0].lessons[0].title = '';
    (d.modules[0].lessons[0].key_takeaways as string[]) = [' '];
    const notes = draftReviewNotes(d).join('\n');
    expect(notes).toContain('module 1 description');
    expect(notes).toContain('module 1 lesson 1 key takeaway');
    expect(notes).toContain('"(untitled)" has no quiz questions');
  });

  it('only calls two positions a pattern from eight questions with more than two options', () => {
    const only = (n: number, options: string[]) =>
      draftReviewNotes(draft(Array.from({ length: n }, (_, i) => q(options, i % 2)))).join('\n');
    expect(only(8, ['aa', 'bb', 'cc'])).toContain('only ever sits in 2');
    expect(only(6, ['aa', 'bb', 'cc'])).not.toContain('only ever sits');
    expect(only(8, ['aa', 'bb'])).not.toContain('only ever sits');
  });

  it('allows the longest answer to be right in two of five questions, not three', () => {
    const some = (n: number) =>
      draftReviewNotes(
        draft(
          Array.from({ length: 5 }, (_, i) =>
            q(
              ['aa', 'bb', 'cc'].map((o, k) => (i < n && k === i % 3 ? `${o} long` : o)),
              i % 3
            )
          )
        )
      ).join('\n');
    expect(some(2)).not.toContain('longest option');
    expect(some(3)).toContain('longest option in 3 of 5');
  });

  it('counts a marker however long its explanation is', () => {
    const c = `NZ too. [CHECK SOURCE] and [CHECK SOURCE: ${'which figure applies here '.repeat(8)}]`;
    expect(draftReviewNotes(draft(even, c)).join('\n')).toContain('2 point(s)');
  });

  it('names blank fields', () => {
    const d = draft(even, '<p>&nbsp;</p>');
    d.modules[0].name = ' ';
    d.modules[0].lessons[0].title = '';
    const notes = draftReviewNotes(d).join('\n');
    expect(notes).toContain(
      'Blank: module 1 name, module 1 lesson 1 title, module 1 lesson 1 text'
    );
  });

  it.each([
    'worth continuing education credit',
    'an accredited course',
    'IICRC certification',
    'approved by the IICRC',
    'a course that earns one credit',
    'a course for certified staff',
    'a way to receive two credits',
    'a course that gives you 1 credit',
    'recognised by the IICRC',
    'endorsed, we are told, by the IICRC',
    'worth 2 CEUs',
    'good for CPD points',
    'IICRC\napproved',
    'I.I.C.R.C. approved',
    'an NZQA course',
    'a nationally recognised course',
    'a micro-credential',
    'a course the IICRC has recognised',
    'from a recognised IICRC provider',
    'from an IICRC licensee',
    'for certified IICRC contractors',
    'for IICRC-certified trades',
    'for an accredited person',
    'for a certified restoration contractor',
    'for IICRC licensed electricians',
    'licensed by IICRC',
    'a NATA-accredited course',
    'accredited laboratory training',
    'a CARSI course that is approved by the EPA',
    'for a certified asbestos removalist course',
    'a course that is approved by WorkSafe New Zealand',
    'a certificate from CARSI',
    'a course that counts towards your renewal',
    'an acc<b>red</b>ited course',
  ])('flags the licence risk in "%s"', (claim) => {
    expect(draftReviewNotes(draft(even, `NZ too. This is ${claim}.`)).join('\n')).toContain(
      'licence'
    );
  });

  it('counts unsourced points, unusable questions and lessons with no quiz', () => {
    expect(
      draftReviewNotes(
        draft(
          even,
          'NZ: [CHECK SOURCE] and [check  source] and [check&nbsp;<b>source</b>] and (CHECK SOURCE: figure).'
        )
      ).join('\n')
    ).toContain('4 point(s)');
    expect(draftReviewNotes(draft([q(['a', 'b'], 5)])).join('\n')).toContain('Rewrite it');
    expect(draftReviewNotes(draft([])).join('\n')).toContain('no quiz questions');
  });

  it('accepts NZ as New Zealand', () => {
    expect(draftReviewNotes(draft(even, 'WorkSafe NZ says the same.'))).toHaveLength(1);
  });

  it('flags a draft that leaves New Zealand out', () => {
    expect(draftReviewNotes(draft(even, 'Australia only.')).join('\n')).toContain(
      'New Zealand is not mentioned'
    );
  });
});

describe('hasUsableAnswer', () => {
  it('tells a square metre from a metre', () => {
    for (const area of ['10 m²', '10 m<sup>2</sup>', '10 m&sup2;']) {
      expect(hasUsableAnswer(q(['10 m', area], 0))).toBe(true);
    }
  });
  it('tells options apart that hold signs or units', () => {
    expect(hasUsableAnswer(q(['RH<x', 'RH<y', 'RH<z'], 0))).toBe(true);
    expect(hasUsableAnswer(q(['5 mW', '5 MW'], 0))).toBe(true);
  });
  it('refuses a question with one option', () => {
    expect(hasUsableAnswer(q(['a'], 0))).toBe(false);
  });
  it('accepts a marked answer that is on the list', () => {
    expect(hasUsableAnswer(q(['a', 'b'], 1))).toBe(true);
  });
  it('refuses a marked answer that is not on the list, and repeated options', () => {
    expect(hasUsableAnswer(q(['a', 'b'], 2))).toBe(false);
    expect(hasUsableAnswer(q(['Same', 'same '], 0))).toBe(false);
    expect(hasUsableAnswer(q(['TURN IT OFF', 'Turn it off'], 0))).toBe(false);
    expect(hasUsableAnswer(q(['Call the electrician', 'Call  the\nelectrician'], 0))).toBe(false);
    expect(hasUsableAnswer(q(['a', ''], 0))).toBe(false);
    expect(hasUsableAnswer(q(['a', '&nbsp;'], 0))).toBe(false);
    expect(hasUsableAnswer(q(['a', '<b>a</b>'], 0))).toBe(false);
    expect(hasUsableAnswer({ ...q(['a', 'b'], 0), question: '<p></p>' })).toBe(false);
    expect(hasUsableAnswer(q(['a', 'b'], -1))).toBe(false);
    expect(hasUsableAnswer(q(['a', 'b'], 0.5))).toBe(false);
    expect(hasUsableAnswer({ ...q(['a', 'b'], 0), question: ' ' })).toBe(false);
  });
});
