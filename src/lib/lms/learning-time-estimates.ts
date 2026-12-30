/**
 * Estimated learning time for the courses CARSI has word-counted (GP-880).
 *
 * These are ESTIMATES, not measured times: no learner has been timed. The words were counted
 * on 31/12/2026 from the lesson text with the founder-approved safety corrections applied, up to
 * and including set 7b, so merge this count only once those corrections are live. An entry here
 * replaces the duration read from the course row or its old catalogue prose ("Approximately 30
 * minutes"), so a new duration typed in the admin editor has no effect on these courses. When a
 * course's lessons change, recount the words here, or delete the entry once real learners have
 * been timed.
 *
 * Learning time is never a source of CEC hours; those come only from the approvals registry.
 */

/** Every course below ends with the same length of knowledge check. */
const KNOWLEDGE_CHECK_QUESTIONS = 12;

/** Faster reader: the reading and question rates in CARSI's course standard. */
const FASTER = { wordsPerMinute: 230, minutesPerQuestion: 1.5 };

/** Slower reader: the rates in the US accounting profession's 2026 self-study standard. */
const SLOWER = { wordsPerMinute: 180, minutesPerQuestion: 1.85 };

const LESSON_WORDS: Record<string, number> = {
  'introduction-to-advanced-drying-equipment-and-methods': 6816,
  'introduction-to-applied-structural-drying': 6836,
  'introduction-to-basic-carpet-cleaning-and-drying': 5813,
  'introduction-to-odour-control-and-removal-techniques': 6907,
  'introduction-to-safety-procedures-for-water-damage-work': 5688,
  'introduction-to-structural-drying-concepts': 8546,
  'introduction-to-using-personal-protective-equipment': 5921,
  'introduction-to-water-damage-estimating': 5904,
  'introduction-to-water-damage-in-commercial-buildings': 6393,
  'introduction-to-water-damage-principles': 6664,
  'introduction-to-water-damage-restoration': 6863,
  'introduction-to-water-extraction-methods': 6878,
};

export const ESTIMATED_COURSE_SLUGS = Object.keys(LESSON_WORDS);

/** Whole minutes, from a faster reader to a slower one. */
export type LearningTimeEstimate = { minMinutes: number; maxMinutes: number };

function minutesFor(words: number, rate: typeof FASTER): number {
  return Math.round(
    words / rate.wordsPerMinute + KNOWLEDGE_CHECK_QUESTIONS * rate.minutesPerQuestion
  );
}

export function getLearningTimeEstimate(
  slug: string | null | undefined
): LearningTimeEstimate | null {
  const key = slug?.trim().toLowerCase() ?? '';
  if (!Object.hasOwn(LESSON_WORDS, key)) return null;
  const words = LESSON_WORDS[key];
  return { minMinutes: minutesFor(words, FASTER), maxMinutes: minutesFor(words, SLOWER) };
}
