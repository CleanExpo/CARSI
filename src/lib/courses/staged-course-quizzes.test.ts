import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * A staged course and its staged quiz file are loaded together. If a quiz lesson opens one id and
 * the quiz file holds another, the lesson shows nothing and the course can never be completed.
 */
type Lesson = {
  title: string;
  contentType: string;
  contentBody?: string | null;
  resources?: { url?: string }[] | null;
};
type Quiz = {
  quizId: string;
  title: string;
  passPercentage: number;
  questions: { options: string[]; correctIndex: number }[];
};

const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const quizzesIn = (path: string): Quiz[] => (readJson(path) as { quizzes: Quiz[] }).quizzes;

const staged = readdirSync('data/courses')
  .map((slug) => ({ slug, dir: join('data/courses', slug, 'v1-draft') }))
  .filter(({ dir }) => existsSync(join(dir, 'courses-catalog.json')))
  .map(({ slug, dir }) => ({
    slug,
    files: readdirSync(dir)
      .filter((f) => /quiz.*\.json$/.test(f))
      .map((f) => join(dir, f)),
    lessons: (
      readJson(join(dir, 'courses-catalog.json')) as {
        courses: { modules: { lessons: Lesson[] }[] }[];
      }
    ).courses.flatMap((c) => c.modules.flatMap((m) => m.lessons)),
  }));

describe('staged courses and their quizzes', () => {
  it('finds the staged courses', () => expect(staged.length).toBeGreaterThan(8));

  it.each(staged)('$slug: each quiz lesson, its link and the quiz file agree', (course) => {
    const opened = course.lessons.filter((l) => l.contentType === 'quiz');
    const ids = course.files.flatMap(quizzesIn).map((q) => q.quizId);
    expect(opened.map((l) => l.contentBody).sort()).toEqual(ids.sort());
    for (const lesson of opened) {
      const links = (lesson.resources ?? [])
        .map((r) => r.url ?? '')
        .filter((url) => url.startsWith('quiz:'));
      for (const link of links) expect(link, lesson.title).toBe(`quiz:${lesson.contentBody}`);
    }
  });

  it('no staged quiz can be passed by always picking the longest answer', () => {
    // Water Damage Restoration Fundamentals is published and changes in its own pull request.
    const easy = staged
      .filter((c) => c.slug !== 'water-damage-restoration-fundamentals')
      .flatMap((c) => c.files)
      .flatMap(quizzesIn)
      .filter((q) => {
        const right = q.questions.reduce((sum, { options, correctIndex }) => {
          const longest = Math.max(...options.map((o) => o.length));
          const tied = options.filter((o) => o.length === longest).length;
          return sum + (options[correctIndex]!.length === longest ? 1 / tied : 0);
        }, 0);
        return (right / q.questions.length) * 100 >= q.passPercentage;
      });
    expect(easy.map((q) => q.title)).toEqual([]);
  });
});
