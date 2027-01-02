import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  QUIZ_FILES,
  parseSeedArgs,
  resolveQuizFilesForSlug,
  runQuizSeed,
  type QuizSeedDb,
} from './quiz-seed';

const SEED_DIR = join(process.cwd(), 'data', 'seed');
const WDRF = 'water-damage-restoration-fundamentals';
const WDRF_FILE = JSON.parse(
  readFileSync(join(SEED_DIR, 'water-damage-restoration-fundamentals-quiz.json'), 'utf8')
) as { quizzes: { quizId: string; questions: unknown[] }[] };
/** Read from the seed, so the test follows the course when its quizzes change. */
const WDRF_QUIZ_IDS = WDRF_FILE.quizzes.map((q) => q.quizId);
const WDRF_QUIZ = WDRF_QUIZ_IDS[0];
const WDRF_QUESTIONS = WDRF_FILE.quizzes.reduce((n, q) => n + q.questions.length, 0);

/** Every quiz id written anywhere in data/seed, so each has a lesson that opens it. */
const ALL_QUIZ_IDS = [SEED_DIR, join(SEED_DIR, 'assessment-drafts')].flatMap((dir) =>
  readdirSync(dir)
    .filter((n) => /quiz.*\.json$/.test(n))
    .flatMap((n) =>
      (
        JSON.parse(readFileSync(join(dir, n), 'utf8')) as { quizzes: { quizId: string }[] }
      ).quizzes.map((q) => q.quizId)
    )
);

type CreateArgs = { create: { courseId: string } };

/** Mocked Prisma: every course in the catalogue exists, with id `course:<slug>`. */
function mockDb(existingQuizzes: Record<string, string> = {}, openedQuizIds = ALL_QUIZ_IDS) {
  const db = {
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(db)) as ReturnType<
      typeof vi.fn
    >,
    lmsLesson: {
      findMany: vi.fn(async () => openedQuizIds.map((id) => ({ contentBody: id }))),
    },
    lmsCourse: {
      findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => ({
        id: `course:${where.slug}`,
      })),
    },
    lmsQuiz: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) =>
        existingQuizzes[where.id] ? { courseId: existingQuizzes[where.id] } : null
      ),
      upsert: vi.fn(async ({ create }: CreateArgs) => ({ courseId: create.courseId })),
    },
    lmsQuizQuestion: {
      findMany: vi.fn(async () => []),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
    },
  };
  return db;
}

function run(argv: string[], db = mockDb(), seedDir = SEED_DIR) {
  const getDb = vi.fn(async () => db as unknown as QuizSeedDb);
  const log = vi.fn();
  const error = vi.fn();
  return {
    db,
    getDb,
    log,
    error,
    done: runQuizSeed(argv, { seedDir, getDb, log, error }),
  };
}

function writeCount(db: ReturnType<typeof mockDb>) {
  return (
    db.lmsQuiz.upsert.mock.calls.length +
    db.lmsQuizQuestion.deleteMany.mock.calls.length +
    db.lmsQuizQuestion.create.mock.calls.length +
    db.lmsQuizQuestion.update.mock.calls.length
  );
}

const tmpDirs: string[] = [];
afterEach(() => {
  while (tmpDirs.length) rmSync(tmpDirs.pop()!, { recursive: true, force: true });
});

describe('parseSeedArgs', () => {
  it('refuses to run with neither --slug nor --all', () => {
    expect(() => parseSeedArgs([])).toThrow(/Refusing to run/);
    expect(() => parseSeedArgs(['--dry-run'])).toThrow(/Refusing to run/);
  });
  it('rejects both, unknown flags and path-like slugs', () => {
    expect(() => parseSeedArgs(['--slug=a', '--all'])).toThrow(/not both/);
    expect(() => parseSeedArgs(['--slg=a'])).toThrow(/Unknown argument/);
    expect(() => parseSeedArgs(['--slug=../secrets'])).toThrow(/not a valid course slug/);
    expect(() => parseSeedArgs(['--slug='])).toThrow(/not a valid course slug/);
  });
  it('parses a slug run', () => {
    expect(parseSeedArgs([`--slug=${WDRF}`, '--dry-run'])).toEqual({
      mode: 'slug',
      slug: WDRF,
      dryRun: true,
      allowDraft: false,
    });
  });
});

describe('runQuizSeed --slug', () => {
  it('touches only that course and only its quiz ids', async () => {
    const r = run([`--slug=${WDRF}`]);
    expect(await r.done).toBe(0);
    const courseSlugs = r.db.lmsCourse.findUnique.mock.calls.map(([a]) => a.where.slug);
    expect(courseSlugs).toEqual([WDRF]);
    const upserted = r.db.lmsQuiz.upsert.mock.calls.map(
      ([a]) => (a as unknown as { where: { id: string } }).where.id
    );
    expect(upserted).toEqual(WDRF_QUIZ_IDS);
    const questionQuizIds = new Set([
      ...r.db.lmsQuizQuestion.findMany.mock.calls.map(
        ([a]) => (a as { where: { quizId: string } }).where.quizId
      ),
      ...r.db.lmsQuizQuestion.deleteMany.mock.calls.map(
        ([a]) => (a as { where: { quizId: string } }).where.quizId
      ),
      ...r.db.lmsQuizQuestion.create.mock.calls.map(
        ([a]) => (a as { data: { quizId: string } }).data.quizId
      ),
    ]);
    expect([...questionQuizIds]).toEqual(WDRF_QUIZ_IDS);
    expect(r.db.lmsQuizQuestion.create).toHaveBeenCalledTimes(WDRF_QUESTIONS);
  });

  it('does not use the draft for a catalogue course (drafts carry different quizIds)', () => {
    const resolved = resolveQuizFilesForSlug(WDRF, SEED_DIR, { allowDraft: true });
    expect(resolved.map((r) => r.source)).toEqual(['catalogue']);
    expect(resolved[0].file.quizzes[0].quizId).toBe(WDRF_QUIZ);
  });

  it('unknown slug exits non-zero and never connects or writes', async () => {
    const r = run(['--slug=no-such-course']);
    expect(await r.done).toBe(1);
    expect(r.getDb).not.toHaveBeenCalled();
    expect(writeCount(r.db)).toBe(0);
    expect(r.error.mock.calls[0][0]).toMatch(/No quiz file for course "no-such-course"/);
  });

  it('missing --slug and --all exits non-zero and never connects', async () => {
    const r = run([]);
    expect(await r.done).toBe(1);
    expect(r.getDb).not.toHaveBeenCalled();
    expect(writeCount(r.db)).toBe(0);
  });

  it('a draft-only course (Level 2 Mould) needs --allow-draft', async () => {
    const refused = run(['--slug=level-2-mould-remediation']);
    expect(await refused.done).toBe(1);
    expect(refused.getDb).not.toHaveBeenCalled();
    expect(refused.error.mock.calls[0][0]).toMatch(/--allow-draft/);

    const allowed = run(['--slug=level-2-mould-remediation', '--allow-draft']);
    expect(await allowed.done).toBe(0);
    expect(allowed.db.lmsCourse.findUnique.mock.calls.map(([a]) => a.where.slug)).toEqual([
      'level-2-mould-remediation',
    ]);
    expect(allowed.db.lmsQuiz.upsert).toHaveBeenCalledTimes(1);
  });

  it('--dry-run prints the plan and never connects', async () => {
    const r = run([`--slug=${WDRF}`, '--dry-run']);
    expect(await r.done).toBe(0);
    expect(r.getDb).not.toHaveBeenCalled();
    expect(r.log.mock.calls.flat().join('\n')).toContain(WDRF_QUIZ);
  });

  it('refuses to re-parent a quiz id owned by another course, writing nothing', async () => {
    const r = run([`--slug=${WDRF}`], mockDb({ [WDRF_QUIZ]: 'course:someone-else' }));
    expect(await r.done).toBe(1);
    expect(writeCount(r.db)).toBe(0);
  });

  it('an invalid quiz anywhere in the file writes nothing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'quiz-seed-'));
    tmpDirs.push(dir);
    for (const name of QUIZ_FILES) {
      writeFileSync(join(dir, name), readFileSync(join(SEED_DIR, name)));
    }
    mkdirSync(join(dir, 'assessment-drafts'));
    writeFileSync(
      join(dir, 'assessment-drafts', 'broken-course.quizzes.json'),
      JSON.stringify({
        courseSlug: 'broken-course',
        quizzes: [
          {
            quizId: 'q1',
            title: 'ok',
            passPercentage: 70,
            attemptsAllowed: 3,
            questions: [{ questionText: 'a', options: ['x', 'y'], correctIndex: 0 }],
          },
          {
            quizId: 'q2',
            title: 'bad',
            passPercentage: 70,
            attemptsAllowed: 3,
            questions: [{ questionText: 'b', options: ['x', 'y'], correctIndex: 5 }],
          },
        ],
      })
    );
    const r = run(['--slug=broken-course', '--allow-draft'], mockDb(), dir);
    expect(await r.done).toBe(1);
    expect(r.getDb).not.toHaveBeenCalled();
    expect(writeCount(r.db)).toBe(0);
  });
});

describe('runQuizSeed --all', () => {
  it('with --allow-draft keeps the catalogue-wide behaviour: every QUIZ_FILES course, exit 0', async () => {
    const r = run(['--all', '--allow-draft']);
    expect(await r.done).toBe(0);
    expect(r.db.lmsCourse.findUnique).toHaveBeenCalledTimes(QUIZ_FILES.length);
    expect(r.error).not.toHaveBeenCalled();
  });

  it('a refused file does not hold its quiz ids: the good file after it still loads', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'quiz-seed-'));
    tmpDirs.push(dir);
    const [first, second] = QUIZ_FILES;
    const file = JSON.parse(
      readFileSync(join(SEED_DIR, 'agi-essentials-small-business-quiz.json'), 'utf8')
    );
    writeFileSync(join(dir, first), JSON.stringify({ ...file, courseSlug: 'missing-course' }));
    writeFileSync(join(dir, second), JSON.stringify(file));
    const db = mockDb();
    db.lmsCourse.findUnique.mockImplementation((async ({ where }: { where: { slug: string } }) =>
      where.slug === 'missing-course' ? null : { id: `course:${where.slug}` }) as never);
    const r = run(['--all', '--allow-draft'], db, dir);
    expect(await r.done).toBe(0);
    expect(r.db.lmsQuiz.upsert).toHaveBeenCalledTimes(file.quizzes.length);
    expect(r.error.mock.calls.flat().join(' ')).not.toContain('is used twice');
  });

  it('can load the Level 3 mould quiz, which was once left off the list', () => {
    expect(QUIZ_FILES).toContain('level-3-mould-remediation-c5797369-quiz.json');
  });

  it('skips a second file that uses a quiz id an earlier file already used', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'quiz-seed-'));
    tmpDirs.push(dir);
    const [first, second] = QUIZ_FILES;
    const file = JSON.parse(
      readFileSync(join(SEED_DIR, 'agi-essentials-small-business-quiz.json'), 'utf8')
    );
    for (const name of [first, second]) writeFileSync(join(dir, name), JSON.stringify(file));
    const r = run(['--all', '--allow-draft'], mockDb(), dir);
    expect(await r.done).toBe(0);
    expect(r.db.lmsQuiz.upsert).toHaveBeenCalledTimes(file.quizzes.length);
    expect(r.error.mock.calls.flat().join(' ')).toContain('is used twice');
  });
});

describe('what the run says about the database', () => {
  const slug = `--slug=${WDRF}`;
  const said = (r: ReturnType<typeof run>) =>
    [...r.log.mock.calls, ...r.error.mock.calls].flat().join('\n');

  it('refuses a quiz that no lesson opens, before writing', async () => {
    const r = run(
      [slug],
      mockDb(
        {},
        ALL_QUIZ_IDS.filter((id) => id !== WDRF_QUIZ_IDS[1])
      )
    );
    expect(await r.done).toBe(1);
    expect(said(r)).toContain(`opens quiz ${WDRF_QUIZ_IDS[1]}`);
    expect(said(r)).toContain('Nothing was written.');
    expect(writeCount(r.db)).toBe(0);
  });

  it('looks for the lesson in the same course only', async () => {
    const r = run([slug]);
    await r.done;
    expect(r.db.lmsLesson.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { contentType: 'quiz', module: { courseId: `course:${WDRF}` } },
      })
    );
  });

  it('says nothing was written when a write fails part-way', async () => {
    const db = mockDb();
    db.lmsQuizQuestion.create.mockRejectedValue(new Error('disk full'));
    const r = run([slug], db);
    expect(await r.done).toBe(1);
    expect(said(r)).toContain('Nothing was written.');
  });

  it('does not say nothing was written when the answer to the save is lost', async () => {
    const db = mockDb();
    db.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      await fn(db);
      throw new Error('Connection terminated');
    });
    const r = run([slug], db);
    expect(await r.done).toBe(1);
    expect(said(r)).not.toContain('Nothing was written');
    expect(said(r)).toContain('may or may not have been written');
  });

  it('reads the database back after a lost answer, and reports a save that went through', async () => {
    const db = mockDb();
    const quizzes = new Map<string, object>();
    const questions = new Map<string, object[]>();
    db.lmsQuiz.findUnique.mockImplementation(
      (async ({ where }: { where: { id: string } }) => quizzes.get(where.id) ?? null) as never
    );
    db.lmsQuiz.upsert.mockImplementation((async ({ create }: { create: { id: string } }) => {
      quizzes.set(create.id, create);
      return create;
    }) as never);
    db.lmsQuizQuestion.findMany.mockImplementation(
      (async (a: { where: { quizId: string } }) => questions.get(a.where.quizId) ?? []) as never
    );
    db.lmsQuizQuestion.create.mockImplementation((async ({
      data,
    }: {
      data: { quizId: string };
    }) => {
      questions.set(data.quizId, [...(questions.get(data.quizId) ?? []), data]);
      return data;
    }) as never);
    db.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      await fn(db);
      throw new Error('Connection terminated');
    });
    const r = run([slug], db);
    expect(await r.done).toBe(0);
    expect(said(r)).toContain(`Seeded ${WDRF_QUIZ_IDS.length} quiz(zes)`);
  });

  it('two loads of one new id for two courses: the second is refused by the write itself', async () => {
    // Both see no quiz when they check. The other load then saves its quiz first.
    const db = mockDb();
    db.lmsQuiz.upsert.mockResolvedValue({ courseId: 'course:the-other-load' });
    const r = run([slug], db);
    expect(await r.done).toBe(1);
    expect(said(r)).toContain('already belongs to another course');
    expect(db.lmsQuizQuestion.findMany).not.toHaveBeenCalled();
    expect(db.lmsQuizQuestion.deleteMany).not.toHaveBeenCalled();
    expect(db.lmsQuizQuestion.create).not.toHaveBeenCalled();
  });

  it('the preview refuses two files of one course that share a quiz id, as the write does', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'quiz-seed-'));
    tmpDirs.push(dir);
    const file = JSON.parse(
      readFileSync(join(SEED_DIR, 'agi-essentials-small-business-quiz.json'), 'utf8')
    );
    QUIZ_FILES.forEach((name, i) =>
      writeFileSync(
        join(dir, name),
        JSON.stringify(i < 2 ? { ...file, courseSlug: 'one' } : { courseSlug: 'x', quizzes: [] })
      )
    );
    const r = run(['--slug=one', '--dry-run', '--allow-draft'], mockDb(), dir);
    expect(await r.done).toBe(1);
    expect(said(r)).toContain('is used twice');
  });

  it('the preview refuses a quiz no catalogue lesson opens, before the course is loaded', async () => {
    // The real files, with the quiz lesson taken out of a copy of the catalogue.
    const dir = mkdtempSync(join(tmpdir(), 'quiz-seed-'));
    tmpDirs.push(dir);
    for (const name of QUIZ_FILES) {
      writeFileSync(join(dir, name), readFileSync(join(SEED_DIR, name), 'utf8'));
    }
    const catalogue = JSON.parse(readFileSync(join(SEED_DIR, 'courses-catalog.json'), 'utf8')) as {
      courses: { slug: string; modules?: { lessons: Record<string, string | null>[] }[] }[];
    };
    for (const m of catalogue.courses.find((c) => c.slug === 'carpet-cleaning-fundamentals')!
      .modules!) {
      m.lessons = m.lessons.filter((l) => l.contentType !== 'quiz');
    }
    writeFileSync(join(dir, 'courses-catalog.json'), JSON.stringify(catalogue));
    const r = run(
      ['--slug=carpet-cleaning-fundamentals', '--dry-run', '--allow-draft'],
      mockDb(),
      dir
    );
    expect(await r.done).toBe(1);
    expect(said(r)).toContain('No lesson in "carpet-cleaning-fundamentals" opens quiz');
    expect(r.getDb).not.toHaveBeenCalled();
  });

  it('--all counts a file with a lost answer as not confirmed, never as skipped', async () => {
    const db = mockDb();
    db.$transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
      await fn(db);
      throw new Error('Connection terminated');
    });
    const r = run(['--all', '--allow-draft'], db);
    expect(await r.done).toBe(0);
    expect(said(r)).toContain('0 file(s) skipped');
    expect(said(r)).toContain(`${QUIZ_FILES.length} file(s) NOT CONFIRMED`);
  });

  it('every quiz on the list is opened by a lesson of its course in the catalogue', () => {
    const { courses } = JSON.parse(
      readFileSync(join(SEED_DIR, 'courses-catalog.json'), 'utf8')
    ) as {
      courses: { slug: string; modules?: { lessons: Record<string, string | null>[] }[] }[];
    };
    const unopened = QUIZ_FILES.flatMap((name) => {
      const file = JSON.parse(readFileSync(join(SEED_DIR, name), 'utf8')) as {
        courseSlug: string;
        quizzes: { quizId: string }[];
      };
      const opened = (courses.find((c) => c.slug === file.courseSlug)?.modules ?? [])
        .flatMap((m) => m.lessons)
        .filter((l) => l.contentType === 'quiz')
        .map((l) => l.contentBody);
      return file.quizzes.some((q) => !opened.includes(q.quizId)) ? [name] : [];
    });
    expect(unopened).toEqual([]);
  });
});
