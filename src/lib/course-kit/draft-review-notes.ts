/**
 * Review notes for an AI-generated course draft: faults a person must fix before the draft is used.
 *
 * Each check answers a fault the December 2026 quiz check or lesson corrections found in real CARSI
 * courses. They are hints for the reviewer, never a pass: an empty list is not an approval.
 */

export interface ReviewableQuestion {
  question: string;
  options: string[];
  correct_index: number;
}

export interface ReviewableDraft {
  modules: Array<{
    name: string;
    description: string;
    lessons: Array<{
      title: string;
      content: string;
      key_takeaways: string[];
      quiz_questions: ReviewableQuestion[];
    }>;
  }>;
}

/** The right answer may be the single longest option in at most this share of questions. */
export const LONGEST_ANSWER_LIMIT = 0.4;
/** The right answer may sit in the same position in at most this share of questions. */
export const SAME_POSITION_LIMIT = 0.6;
/** Fewer questions than this say nothing about a pattern. */
const MIN_QUESTIONS_FOR_PATTERN = 4;
/** From this many questions on, right answers that only ever use two positions are a pattern too. */
const MIN_QUESTIONS_FOR_TWO_POSITIONS = 8;

/** True when the question is written, its marked answer is on the list and no option is blank or repeated. */
export function hasUsableAnswer(q: ReviewableQuestion): boolean {
  const seen = q.options.map((o) => o.trim().replace(/\s+/g, ' ').toLowerCase());
  return (
    q.question.trim() !== '' &&
    Number.isInteger(q.correct_index) &&
    q.correct_index >= 0 &&
    q.correct_index < q.options.length &&
    seen.every(Boolean) &&
    new Set(seen).size === seen.length
  );
}

function rightAnswerIsLongest(q: ReviewableQuestion): boolean {
  const right = q.options[q.correct_index]?.trim().length ?? 0;
  return q.options.every((o, i) => i === q.correct_index || o.trim().length < right);
}

export function draftReviewNotes(draft: ReviewableDraft): string[] {
  const notes: string[] = [];
  const lessons = draft.modules.flatMap((m) => m.lessons);
  // A question with no usable answer has no right answer to measure, so it stays out of the patterns.
  const questions = lessons.flatMap((l) => l.quiz_questions).filter(hasUsableAnswer);
  const text = draft.modules
    .flatMap((m) => [
      m.name,
      m.description,
      ...m.lessons.flatMap((l) => [
        l.title,
        l.content,
        ...l.key_takeaways,
        ...l.quiz_questions.flatMap((q) => [q.question, ...q.options]),
      ]),
    ])
    .join('\n');

  for (const lesson of lessons) {
    if (lesson.quiz_questions.length === 0) {
      notes.push(`"${lesson.title}" has no quiz questions.`);
    }
    for (const q of lesson.quiz_questions.filter((x) => !hasUsableAnswer(x))) {
      notes.push(
        `"${lesson.title}": the question "${q.question.trim() || '(blank)'}" is blank, has a missing right answer, or has a blank or repeated option. Rewrite it.`
      );
    }
  }
  const gaps = (text.match(/\[\s*check source\s*\]/gi) ?? []).length;
  if (gaps > 0) {
    notes.push(
      `${gaps} point(s) are marked [CHECK SOURCE]. Find a source for each one or remove it.`
    );
  }
  if (
    /\bCECs?\b|continuing education|\baccredit|IICRC[\s-]+(?:approv|certif|endors)|(?:approved|endorsed|recognised) by (?:the )?IICRC|\b(?:earns?|worth|counts? (?:for|towards?))\b[^.\n]{0,40}\bcredits?\b|\bcertified\b(?!\s+(?:electrician|plumber|gasfitter|builder|laborator))/i.test(
      text
    )
  ) {
    notes.push(
      'The draft mentions credits, accreditation, approval or IICRC certification. Remove it unless the approval is on file: a wrong claim can cost CARSI its licence.'
    );
  }

  if (questions.length >= MIN_QUESTIONS_FOR_PATTERN) {
    const longest = questions.filter(rightAnswerIsLongest).length;
    if (longest / questions.length > LONGEST_ANSWER_LIMIT) {
      notes.push(
        `The right answer is the longest option in ${longest} of ${questions.length} usable questions, so learners can guess it. Even out the options.`
      );
    }
    const counts = new Map<number, number>();
    for (const q of questions) counts.set(q.correct_index, (counts.get(q.correct_index) ?? 0) + 1);
    const most = Math.max(...counts.values());
    if (most / questions.length > SAME_POSITION_LIMIT) {
      notes.push(
        `The right answer is in the same position in ${most} of ${questions.length} usable questions. Move some of them.`
      );
    } else if (
      questions.length >= MIN_QUESTIONS_FOR_TWO_POSITIONS &&
      counts.size <= 2 &&
      questions.every((q) => q.options.length > 2)
    ) {
      notes.push(
        `The right answer only ever sits in ${counts.size} positions across ${questions.length} usable questions. Use the other positions too.`
      );
    }
  }
  if (
    /\bS500[\s:(\u2010-\u2015-]*20(?!25)\d{2}\b/i.test(text) ||
    /ANSI\/IICRC\s+S500/i.test(text)
  ) {
    notes.push(
      'The draft cites an old edition of the water damage standard. Use AS-IICRC S500:2025.'
    );
  }
  if (!/\b(New Zealand|NZ)\b/i.test(text)) {
    notes.push('New Zealand is not mentioned. State the New Zealand position wherever it differs.');
  }
  notes.push(
    'Check every fact, figure and law against its source before use. An AI wrote this draft and no person has checked it.'
  );
  return notes;
}
