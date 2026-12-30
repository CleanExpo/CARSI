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

  it.each(['S500-2021', 'S500\u20132021', 'S500 (2021)', 'ANSI/IICRC S500:2025'])(
    'flags the wrong citation %s',
    (c) => {
      expect(draftReviewNotes(draft(even, `NZ too. See ${c}.`)).join('\n')).toContain(
        'old edition'
      );
    }
  );

  it.each([
    'worth continuing education credit',
    'an accredited course',
    'IICRC certification',
    'approved by the IICRC',
    'a course that earns one credit',
    'a course for certified staff',
  ])('flags the licence risk in "%s"', (claim) => {
    expect(draftReviewNotes(draft(even, `NZ too. This is ${claim}.`)).join('\n')).toContain(
      'licence'
    );
  });

  it('counts unsourced points, unusable questions and lessons with no quiz', () => {
    expect(
      draftReviewNotes(draft(even, 'NZ: [CHECK SOURCE] and [check source].')).join('\n')
    ).toContain('2 point(s)');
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
  it('accepts a marked answer that is on the list', () => {
    expect(hasUsableAnswer(q(['a', 'b'], 1))).toBe(true);
  });
  it('refuses a marked answer that is not on the list, and repeated options', () => {
    expect(hasUsableAnswer(q(['a', 'b'], 2))).toBe(false);
    expect(hasUsableAnswer(q(['Same', 'same '], 0))).toBe(false);
    expect(hasUsableAnswer(q(['Call the electrician', 'Call  the\nelectrician'], 0))).toBe(false);
    expect(hasUsableAnswer(q(['a', ''], 0))).toBe(false);
    expect(hasUsableAnswer(q(['a', 'b'], -1))).toBe(false);
    expect(hasUsableAnswer(q(['a', 'b'], 0.5))).toBe(false);
    expect(hasUsableAnswer({ ...q(['a', 'b'], 0), question: ' ' })).toBe(false);
  });
});
