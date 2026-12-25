import { sanitizeCourseHtml } from '@/lib/lms/markdown-course-body';

/**
 * Splits a Course Standard v1 lesson body into its seven parts so the field lesson layout can give
 * each one its own place. Input is HTML that has already been sanitised for students, but each part
 * is sanitised again: older browsers leave `<` unescaped inside attributes, so a cut made in the
 * middle of an attribute could otherwise turn its harmless text into live markup.
 */

export const FIELD_LESSON_PARTS = [
  'On the job',
  'The idea',
  'See it',
  'Do it in metric',
  'Field download',
  'Check yourself',
  'Takeaway',
  'Sources for this lesson',
] as const;
export type FieldLessonPart = (typeof FIELD_LESSON_PARTS)[number];

export interface FieldLessonSections {
  /** Whatever comes before the first part: the learning objective. */
  intro: string;
  /** The first figure in "See it", lifted out to open the lesson. */
  hero: string;
  parts: Partial<Record<FieldLessonPart, string>>;
}

const HEADING = /<h3[^>]*>([\s\S]*?)<\/h3>/gi;
const FIRST_FIGURE = /<figure[^>]*>[\s\S]*?<\/figure>/i;

/** A browser drops one line break after `<pre>` each time it reads HTML; put it back before we do. */
const sanitisePart = (part: string) =>
  sanitizeCourseHtml(
    part.replace(/(<pre(?:\s+[^\s"'=<>]+(?:="[^"]*")?)*\s*>)\n/gi, '$1\n\n')
  ).trim();

/** Null when the seven parts are not all there; the caller then shows the lesson the ordinary way. */
export function splitFieldLesson(html: string): FieldLessonSections | null {
  const marks: { part: FieldLessonPart; start: number; end: number }[] = [];
  for (const match of html.matchAll(HEADING)) {
    const heading = match[1].replace(/<[^>]+>/g, '').trim();
    const part = FIELD_LESSON_PARTS.find((p) => p === heading);
    if (part) marks.push({ part, start: match.index, end: match.index + match[0].length });
  }
  const parts: FieldLessonSections['parts'] = {};
  marks.forEach((mark, i) => {
    parts[mark.part] = sanitisePart(html.slice(mark.end, marks[i + 1]?.start ?? html.length));
  });
  const required = FIELD_LESSON_PARTS.slice(0, 7);
  if (marks.length !== new Set(marks.map((m) => m.part)).size || !required.every((p) => parts[p])) {
    return null;
  }
  const hero = parts['See it']?.match(FIRST_FIGURE)?.[0] ?? '';
  if (hero) parts['See it'] = parts['See it']?.replace(hero, '').trim();
  return { intro: sanitisePart(html.slice(0, marks[0].start)), hero, parts };
}
