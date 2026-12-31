/**
 * Review notes for an AI-generated course draft: faults a person must fix before the draft is used.
 *
 * Each check answers a fault the December 2026 quiz check or lesson corrections found in real CARSI
 * courses. They are hints for the reviewer, never a pass: an empty list is not an approval.
 */
import { IICRC_CODES, ORDINARY_WORD_CODES } from '../iicrc-codes';
import { matchableText, visibleText } from './visible-text';

/** A code that is also an everyday abbreviation counts only beside the IICRC's name. */
const DISCIPLINE_CODE = new RegExp(
  `\\b(?:${IICRC_CODES.filter((c) => !ORDINARY_WORD_CODES.has(c)).join('|')})\\b|` +
    `\\bIICRC\\b[^.]{0,40}\\b(?:${[...ORDINARY_WORD_CODES].join('|')})\\b`
);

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
  // Capitals count beside a figure: 5 mW and 5 MW are different answers.
  const shown = (field: string) => {
    const text = visibleText(field).replace(/\n/g, ' ');
    return /\d/.test(text) ? text : text.toLowerCase();
  };
  const seen = q.options.map(shown);
  return (
    shown(q.question) !== '' &&
    q.options.length >= 2 &&
    Number.isInteger(q.correct_index) &&
    q.correct_index >= 0 &&
    q.correct_index < q.options.length &&
    seen.every(Boolean) &&
    new Set(seen).size === seen.length
  );
}

function rightAnswerIsLongest(q: ReviewableQuestion): boolean {
  const right = visibleText(q.options[q.correct_index] ?? '').length;
  return q.options.every((o, i) => i === q.correct_index || visibleText(o).length < right);
}

/**
 * Credit, approval and certification claims. The builder is told to write none of these, so any
 * mention is worth a look; only everyday uses of the same words are left out.
 */
const CREDIT_CLAIM = new RegExp(
  [
    String.raw`\b(?:CECs?|CEUs?)\b`,
    String.raw`\bCPD (?:points?|hours?|credits?|units?)\b`,
    String.raw`\bcontinuing (?:professional )?education\b`,
    String.raw`\baccredit`,
    String.raw`(?<!\b(?:tax|on|in|store|of) )\bcredits?\b(?! (?:cards?|notes?|accounts?|terms?|checks?|limits?|ratings?|history|union)\b)`,
    String.raw`\bIICRC\b[^.\n]{0,60}\b(?:approv|certif|endors|recogni[sz]|sanction|authori[sz]|licen[sc])`,
    String.raw`\b(?:approv|certif|endors|recogni[sz]|sanction|authori[sz]|licen[sc])[a-z]*\b[^.\n]{0,40}\bIICRC\b`,
    String.raw`\bcertified\b`,
    String.raw`\b(?:NZQA|ASQA)\b|\bnationally recogni[sz]ed\b|\bunit standards?\b|\bmicro-?credentials?\b`,
    String.raw`\b(?:course|training|program(?:me)?|module|CARSI)\b[^.\n]{0,40}\b(?:approved|endorsed|recogni[sz]ed|sanctioned) by\b`,
    String.raw`\bcertificat\w+ (?:from|by|with|through) CARSI\b`,
    String.raw`\b(?:counts?|goes) towards?\b[^.\n]{0,40}\b(?:renewal|recertification|certification)\b`,
    String.raw`\bI\.? ?I\.? ?C\.? ?R\.? ?C\.? (?:approv|certif|endors)`,
  ].join('|'),
  'i'
);

/**
 * Safety wording that uses the same words, such as "a licensed electrician". It is taken out before
 * the claims are looked for, so a reviewer is never told to doubt it.
 */
const SAFETY_WORDING = new RegExp(
  [
    String.raw`(?<!\bIICRC[ -])\b(?:licen[sc]ed|certified|authori[sz]ed|accredited|recogni[sz]ed)(?: (?!IICRC\b|CARSI\b)\w+)? (?:electrician|plumber|gasfitter|builder|assessor|hygienist|removalist|laborator(?:y|ie)|hazard|risk)s?\b(?! (?:course|training|with this)\b)`,
    String.raw`(?<!\bIICRC[ -])\b(?:licen[sc]ed|authori[sz]ed)(?: (?!IICRC\b|CARSI\b)\w+)? (?:contractor|trade|person|people)s?\b(?! (?:course|training|with this)\b)`,
    String.raw`\b(?:NATA|IANZ)[ -]accredited laborator(?:y|ies)\b(?! (?:course|training)\b)`,
    String.raw`\b(?:chemicals?|products?|disinfectants?|biocides?)\b[^.\n]{0,20}\bapproved by (?:the )?(?:APVMA|EPA)\b`,
  ].join('|'),
  'gi'
);

const GAP = String.raw`[\s:,;/([-]{0,4}`;
const EDITION_WORD = String.raw`(?:(?:edition|version|ed\.?|v\.?)${GAP})?`;
/** Not a measurement: "S500 2000 mm". */
const OLD_YEAR = String.raw`(?:19\d{2}|20(?!25)\d{2})\b(?! ?(?:mm|cm|m|ml|l|kg|g|w|v|va|hours?|lit(?:re|er)s?|met(?:re|er)s?|watts?|volts?)\b)`;
const NUMBERED_EDITION = String.raw`(?:\d{1,2}(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth)${GAP}(?:edition|ed\b)`;
const S500 = String.raw`\bS[ -]?500\b`;
/** The water damage standard with a year that is not 2025, or an edition number, on either side. */
const OLD_EDITION = new RegExp(
  [
    `${S500}${GAP}${EDITION_WORD}(?:of |from |dated |(?:published|released|issued) in )?${OLD_YEAR}`,
    `${S500}${GAP}(?:the )?${NUMBERED_EDITION}`,
    `\\bS[ -]?500:(?:1\\d|2[0-46-9])\\b`,
    `(?:\\b${OLD_YEAR}(?: (?:edition|version))?|\\b${NUMBERED_EDITION})(?: of)?(?: the)? (?:(?:ANSI|AS)[ /-]{1,3})?(?:IICRC )?S[ -]?500\\b`,
  ].join('|'),
  'i'
);
/** The Australian edition is AS-IICRC, not ANSI/IICRC. */
const WRONG_PREFIX = /\bANSI ?[/-]? ?(?:IICRC )?(?:Standard )?S[ -]?500\b/i;

export function draftReviewNotes(draft: ReviewableDraft): string[] {
  const notes: string[] = [];
  const lessons = draft.modules.flatMap((m) => m.lessons);
  // A question with no usable answer has no right answer to measure, so it stays out of the patterns.
  const questions = lessons.flatMap((l) => l.quiz_questions).filter(hasUsableAnswer);
  // Read as a reviewer sees it: no tags, tidy spaces.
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
    .map(matchableText)
    .join('\n');

  draft.modules.forEach((m, mi) => {
    const blank = [
      ...(visibleText(m.name) ? [] : [`module ${mi + 1} name`]),
      ...(visibleText(m.description) ? [] : [`module ${mi + 1} description`]),
      ...m.lessons.flatMap((l, li) => [
        ...(visibleText(l.title) ? [] : [`module ${mi + 1} lesson ${li + 1} title`]),
        ...(visibleText(l.content) ? [] : [`module ${mi + 1} lesson ${li + 1} text`]),
        ...(l.key_takeaways.every((k) => visibleText(k))
          ? []
          : [`module ${mi + 1} lesson ${li + 1} key takeaway`]),
      ]),
    ];
    if (blank.length > 0) notes.push(`Blank: ${blank.join(', ')}. Write it or remove it.`);
  });

  for (const lesson of lessons) {
    const title = visibleText(lesson.title) || '(untitled)';
    if (lesson.quiz_questions.length === 0) {
      notes.push(`"${title}" has no quiz questions.`);
    }
    for (const q of lesson.quiz_questions.filter((x) => !hasUsableAnswer(x))) {
      notes.push(
        `"${title}": the question "${visibleText(q.question) || '(blank)'}" is blank, has a missing right answer, or has a blank or repeated option. Rewrite it.`
      );
    }
  }
  const gaps = (text.match(/[[(]\s*check\s+source\b/gi) ?? []).length;
  if (gaps > 0) {
    notes.push(
      `${gaps} point(s) are marked [CHECK SOURCE]. Find a source for each one or remove it.`
    );
  }
  const claim = text.replace(SAFETY_WORDING, '…').match(CREDIT_CLAIM)?.[0];
  if (claim) {
    notes.push(
      `The draft says "${claim}", which may be a claim about credits, approval or certification. If it is about the course or CARSI, remove it, and look for others. Some of this wording is never allowed, even on an approved course, and a wrong claim can cost CARSI its licence. Credit wording is only ever added later, from the approvals register and the approved wording.`
    );
  }

  if (DISCIPLINE_CODE.test(text)) {
    notes.push(
      'The draft uses an IICRC discipline code (such as WRT). A CARSI course is never named or described with one. Remove it.'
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
  if (OLD_EDITION.test(text)) {
    notes.push(
      'The draft may cite an old edition of the water damage standard. If so, use AS-IICRC S500:2025.'
    );
  } else if (WRONG_PREFIX.test(text)) {
    notes.push(
      'The draft gives the water damage standard the wrong prefix. Write it as AS-IICRC S500:2025.'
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
