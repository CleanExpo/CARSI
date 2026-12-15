/**
 * GP-831: a course folder with no v1-draft (its lessons live only in data/seed) must still be read by
 * the draft-content check. Before, a single-course run on such a course scanned nothing and exited 2,
 * so the course doctor could never pass for it.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { scanDraftCourses } from '../../../scripts/check-draft-course-content';

// A sentence the rules are known to reject (draft-content-checks.test.ts).
const BAD = '<p>Australia moves to Workplace Exposure Limits on 1 December 2026.</p>';
const GOOD = '<p>Record the moisture content of the timber before drying starts.</p>';

let dir: string;
let root: string;
let seed: string;

const course = (slug: string, contentBody: string) => ({
  slug,
  modules: [{ title: 'Module 1', lessons: [{ title: 'Lesson 1', contentBody }] }],
});
const quiz = { questions: [{ questionText: 'What do you record first?', options: ['Moisture'] }] };
const write = (path: string, json: unknown) => writeFileSync(path, JSON.stringify(json));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'draft-content-'));
  root = join(dir, 'courses');
  seed = join(dir, 'seed');
  mkdirSync(root);
  mkdirSync(seed);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('GP-831 draft-content check on courses without a v1-draft folder', () => {
  it('reads the lessons and quiz from the seed catalogue', () => {
    mkdirSync(join(root, 'seed-only', 'evidence'), { recursive: true });
    write(join(seed, 'courses-catalog.json'), [
      course('seed-only', GOOD),
      course('no-folder', BAD),
    ]);
    write(join(seed, 'seed-only-quiz.json'), quiz);
    const r = scanDraftCourses(root, seed);
    expect(r).toMatchObject({ courses: 1, lessons: 1, quizQuestions: 1, hits: [] });
  });

  it('reports a finding in a seed lesson', () => {
    mkdirSync(join(root, 'seed-only'));
    write(join(seed, 'courses-catalog.json'), { courses: [course('seed-only', BAD)] });
    const r = scanDraftCourses(root, seed);
    expect(r.hits.map((h) => h.rule)).toContain('wel-date-unqualified');
    expect(r.hits[0].where).toContain('seed-only');
  });

  it('reads v1-draft, not the seed, when the course has a v1-draft folder', () => {
    mkdirSync(join(root, 'drafted', 'v1-draft'), { recursive: true });
    write(join(root, 'drafted', 'v1-draft', 'courses-catalog.json'), [course('drafted', GOOD)]);
    write(join(seed, 'courses-catalog.json'), [course('drafted', BAD)]);
    expect(scanDraftCourses(root, seed)).toMatchObject({ courses: 1, lessons: 1, hits: [] });
  });

  it('counts nothing for a folder that is in neither place, so an empty scan is still refused', () => {
    mkdirSync(join(root, 'nowhere'));
    write(join(seed, 'courses-catalog.json'), [course('other', GOOD)]);
    expect(scanDraftCourses(root, seed)).toMatchObject({
      courses: 0,
      lessons: 0,
      quizQuestions: 0,
    });
  });
});
