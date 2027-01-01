import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

/** A lesson that says how many graded questions its module check asks must be right. */
const PROMISE = /The module check asks (\w+) questions? on this lesson/;
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

type Lesson = { title: string; contentBody?: string | null };
type Course = { slug: string; modules: { title: string; lessons: Lesson[] }[] };
type Quiz = { title: string; questions: { sourceRef?: string }[] };

const read = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

describe('graded question counts promised in lessons', () => {
  const { courses } = read<{ courses: Course[] }>('data/seed/courses-catalog.json');
  const promised = courses.flatMap((course) =>
    course.modules.flatMap((module) =>
      module.lessons
        .map((lesson) => ({ course, lesson, word: PROMISE.exec(lesson.contentBody ?? '')?.[1] }))
        .filter((p) => p.word)
    )
  );

  it('finds lessons that make the promise', () => {
    expect(promised.length).toBeGreaterThan(20);
  });

  it('matches the quiz of the same course', () => {
    const wrong: string[] = [];
    for (const { course, lesson, word } of promised) {
      const path = `data/seed/${course.slug}-quiz.json`;
      const quizzes = existsSync(path) ? read<{ quizzes: Quiz[] }>(path).quizzes : [];
      // The final check covers every module, so it is not a module check.
      const counts = quizzes
        .filter((q) => !/final/i.test(q.title))
        .map((q) => q.questions.filter((x) => x.sourceRef === lesson.title).length);
      if (!counts.includes(WORDS.indexOf(word as string))) {
        wrong.push(`${course.slug} / ${lesson.title}: says ${word}, quizzes ask ${counts.join(',')}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
