/**
 * A catalogue quiz file that says it is a draft (status "draft", or any status that starts with
 * "DRAFT") must not reach the database unless the operator passes --allow-draft. Before this guard
 * only files in data/seed/assessment-drafts/ were checked, so `--all` and `--slug` wrote catalogue
 * drafts such as the timber floor final check (status "draft", "SME review required before
 * seeding") without a word.
 */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  QUIZ_FILES,
  isDraftStatus,
  preflightQuizFiles,
  runQuizSeed,
  seedQuizPaths,
  type QuizSeedDb,
} from './quiz-seed';

const SEED_DIR = join(process.cwd(), 'data', 'seed');
const TIMBER = 'timber-floor-assessment-restoration';
const TIMBER_FILE = `${TIMBER}-quiz.json`;
const TIMBER_QUIZ_IDS = (
  JSON.parse(readFileSync(join(SEED_DIR, TIMBER_FILE), 'utf8')) as {
    quizzes: { quizId: string }[];
  }
).quizzes.map((q) => q.quizId);

function statusOf(name: string): string | undefined {
  return (JSON.parse(readFileSync(join(SEED_DIR, name), 'utf8')) as { status?: string }).status;
}

/** Stands for a lesson list that opens every quiz these tests write. */
const OPENS_ALL = ['1', '2', '3'].concat(
  [SEED_DIR, join(SEED_DIR, 'assessment-drafts')].flatMap((dir) =>
    readdirSync(dir)
      .filter((n) => /quiz.*\.json$/.test(n))
      .flatMap((n) =>
        (
          JSON.parse(readFileSync(join(dir, n), 'utf8')) as { quizzes: { quizId: string }[] }
        ).quizzes.map((q) => q.quizId)
      )
  )
);

function mockDb() {
  const db = {
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(db)) as ReturnType<
      typeof vi.fn
    >,
    lmsLesson: { findMany: vi.fn(async () => OPENS_ALL.map((id) => ({ contentBody: id }))) },
    lmsCourse: {
      findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => ({
        id: `course:${where.slug}`,
      })),
    },
    lmsQuiz: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async ({ create }: { create: { courseId: string } }) => ({
        courseId: create.courseId,
      })),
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

function run(argv: string[]) {
  const db = mockDb();
  const getDb = vi.fn(async () => db as unknown as QuizSeedDb);
  const log = vi.fn();
  const error = vi.fn();
  return {
    db,
    getDb,
    log,
    error,
    done: runQuizSeed(argv, { seedDir: SEED_DIR, getDb, log, error }),
  };
}

function upsertedIds(db: ReturnType<typeof mockDb>): string[] {
  return db.lmsQuiz.upsert.mock.calls.map(
    (call) => (call as unknown as [{ where: { id: string } }])[0].where.id
  );
}

/** Every call that reached the database, reads included. */
const touched = ({ $transaction, ...models }: ReturnType<typeof mockDb>) =>
  Object.values(models)
    .flatMap((model) => Object.values(model))
    .reduce((sum, fn) => sum + fn.mock.calls.length, $transaction.mock.calls.length);

describe('isDraftStatus', () => {
  it('reads "draft" in any case at the start of the status as a draft', () => {
    expect(isDraftStatus('draft')).toBe(true);
    expect(isDraftStatus('DRAFT — NOT SEEDED — SME/FOUNDER SIGN-OFF REQUIRED')).toBe(true);
    expect(isDraftStatus(' Draft v1')).toBe(true);
    expect(isDraftStatus('draft-v1')).toBe(true);
    expect(isDraftStatus('draft_review')).toBe(true);
    expect(isDraftStatus('draftReview')).toBe(true);
    expect(isDraftStatus('DRAFTNOTAPPROVED')).toBe(true);
    // A wrong guess only asks for the flag, so anything that starts with "draft" counts.
    expect(isDraftStatus('drafted-and-approved')).toBe(true);
    expect(isDraftStatus(null)).toBe(true);
    expect(isDraftStatus(['approved'])).toBe(true);
  });
  it('does not treat approved, unset or other words as a draft', () => {
    expect(isDraftStatus(undefined)).toBe(false);
    expect(isDraftStatus('approved')).toBe(false);
    expect(isDraftStatus('')).toBe(false);
  });
});

describe('quiz seeder refuses a catalogue draft without --allow-draft', () => {
  it('the timber floor quiz file is still marked draft (precondition of this test)', () => {
    expect(isDraftStatus(statusOf(TIMBER_FILE))).toBe(true);
  });

  it('--slug refuses it, never connects and writes nothing', async () => {
    const r = run([`--slug=${TIMBER}`]);
    expect(await r.done).toBe(1);
    expect(r.getDb).not.toHaveBeenCalled();
    expect(r.db.lmsQuiz.upsert).not.toHaveBeenCalled();
    expect(r.error.mock.calls.flat().join('\n')).toMatch(/--allow-draft/);
  });

  it('--slug with --allow-draft seeds it', async () => {
    const r = run([`--slug=${TIMBER}`, '--allow-draft']);
    expect(await r.done).toBe(0);
    expect(upsertedIds(r.db)).toEqual(TIMBER_QUIZ_IDS);
  });

  it('--slug still seeds an approved catalogue course without the flag', async () => {
    const r = run(['--slug=water-damage-restoration-fundamentals']);
    expect(await r.done).toBe(0);
    expect(r.db.lmsQuiz.upsert).toHaveBeenCalled();
  });

  it('--all skips every draft file, names it, and still seeds the rest', async () => {
    const r = run(['--all']);
    expect(await r.done).toBe(0);
    const ids = upsertedIds(r.db);
    for (const id of TIMBER_QUIZ_IDS) expect(ids).not.toContain(id);
    const drafts = QUIZ_FILES.filter((n) => isDraftStatus(statusOf(n)));
    const notDrafts = QUIZ_FILES.filter((n) => !isDraftStatus(statusOf(n)));
    expect(drafts).toContain(TIMBER_FILE);
    const errors = r.error.mock.calls.flat().join('\n');
    for (const n of drafts) expect(errors).toContain(n);
    const seededSlugs = new Set(r.db.lmsCourse.findUnique.mock.calls.map(([a]) => a.where.slug));
    expect(seededSlugs.size).toBe(notDrafts.length);
  });

  it('--all --dry-run reports the same skip and never connects', async () => {
    const r = run(['--all', '--dry-run']);
    expect(await r.done).toBe(0);
    expect(r.getDb).not.toHaveBeenCalled();
    expect(r.error.mock.calls.flat().join('\n')).toContain(TIMBER_FILE);
  });

  it('--all --allow-draft seeds every file, drafts included', async () => {
    const r = run(['--all', '--allow-draft']);
    expect(await r.done).toBe(0);
    expect(r.error).not.toHaveBeenCalled();
    for (const id of TIMBER_QUIZ_IDS) expect(upsertedIds(r.db)).toContain(id);
  });
});

describe('every script that writes a quiz file checks it first', () => {
  const live = join(SEED_DIR, 'floor-care-quizzes.json');
  const draft = join(SEED_DIR, TIMBER_FILE);

  it('refuses the whole list when any file is an unsigned draft', () => {
    expect(() => preflightQuizFiles([live, draft], { allowDraft: false })).toThrow(/--allow-draft/);
    expect(preflightQuizFiles([live, draft], { allowDraft: true })).toHaveLength(2);
    expect(preflightQuizFiles([live], { allowDraft: false })).toHaveLength(1);
  });

  it.each([undefined, 'approved'])(
    'treats a file kept in assessment-drafts/ as a draft when its status is %s',
    async (status) => {
      // The folder alone must be enough: this file does not call itself a draft.
      const root = mkdtempSync(join(tmpdir(), 'quiz-drafts-'));
      try {
        const folder = join(root, 'assessment-drafts');
        mkdirSync(folder);
        const file = JSON.parse(readFileSync(live, 'utf8')) as object;
        for (const [where, refused] of [
          [folder, true],
          [root, false],
        ] as const) {
          const path = join(where, 'a.quizzes.json');
          writeFileSync(path, JSON.stringify({ ...file, status }));
          const db = mockDb();
          const run = seedQuizPaths(db as unknown as QuizSeedDb, [path], []);
          if (refused) {
            await expect(run).rejects.toThrow(/is marked draft .*--allow-draft/s);
            expect(touched(db)).toBe(0);
          } else await expect(run).resolves.toMatchObject({ quizzes: expect.any(Number) });
        }
      } finally {
        rmSync(root, { recursive: true, force: true });
      }
    }
  );

  // Runs each real script against a recording database, not a reading of its source.
  const SCRIPTS: { script: string; args: string[]; draft: boolean }[] = [
    { script: 'seed-h5-bird-flu-quiz', args: [], draft: true },
    { script: 'seed-commercial-floor-care-quiz', args: [], draft: true },
    { script: 'seed-floor-care-quizzes', args: [], draft: false },
    { script: 'seed-assessment-draft', args: [`--file=${draft}`], draft: true },
    { script: 'seed-assessment-draft', args: [`--file=${live}`], draft: false },
  ];

  async function runScript(script: string, args: string[]) {
    const db = mockDb();
    const disconnect = vi.fn(async () => undefined);
    vi.resetModules();
    vi.doMock('@/lib/prisma', () => ({
      prisma: { ...db, $disconnect: disconnect },
    }));
    const exit = vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const argv = process.argv;
    process.argv = ['node', script, ...args];
    try {
      await import(`../../../scripts/${script}.ts`);
      await vi.waitFor(() => expect(disconnect).toHaveBeenCalled());
      return { db, failed: exit.mock.calls.length > 0 };
    } finally {
      process.argv = argv;
      vi.doUnmock('@/lib/prisma');
      vi.restoreAllMocks();
    }
  }

  it.each(SCRIPTS)('$script $args: a draft needs --allow-draft', async (entry) => {
    const plain = await runScript(entry.script, entry.args);
    expect(plain.failed).toBe(entry.draft);
    if (entry.draft) expect(touched(plain.db)).toBe(0);
    else expect(plain.db.lmsQuiz.upsert).toHaveBeenCalled();

    const allowed = await runScript(entry.script, [...entry.args, '--allow-draft']);
    expect(allowed.failed).toBe(false);
    expect(allowed.db.lmsQuiz.upsert).toHaveBeenCalled();
    expect(allowed.db.$transaction).toHaveBeenCalledOnce();
  });

  it('refuses a whole folder of drafts without the flag', async () => {
    const dir = `--dir=${join(SEED_DIR, 'assessment-drafts')}`;
    const { db, failed } = await runScript('seed-assessment-draft', [dir]);
    expect(failed).toBe(true);
    expect(touched(db)).toBe(0);
  });
});

describe('the one quiz writer checks everything before it writes', () => {
  const question = { questionText: 'Q?', options: ['a', 'b'], correctIndex: 0 };
  const quiz = (id: string, extra = {}) => ({
    quizId: id,
    title: `Quiz ${id}`,
    passPercentage: 80,
    attemptsAllowed: 3,
    questions: [question],
    ...extra,
  });
  const write = (dir: string, name: string, courseSlug: string, quizzes: unknown[]) => {
    const path = join(dir, name);
    writeFileSync(path, JSON.stringify({ courseSlug, quizzes }));
    return path;
  };
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'quiz-writer-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const seed = (db: ReturnType<typeof mockDb>, paths: string[]) =>
    seedQuizPaths(db as unknown as QuizSeedDb, paths, []);
  const writes = (db: ReturnType<typeof mockDb>) =>
    [
      db.lmsQuiz.upsert,
      db.lmsQuizQuestion.deleteMany,
      db.lmsQuizQuestion.create,
      db.lmsQuizQuestion.update,
    ].reduce((sum, fn) => sum + fn.mock.calls.length, 0);

  it.each([
    ['no answer', { questions: [{ ...question, correctIndex: undefined }] }],
    ['a null answer', { questions: [{ ...question, correctIndex: null }] }],
    ['half an answer', { questions: [{ ...question, correctIndex: 0.5 }] }],
    ['an answer past the end', { questions: [{ ...question, correctIndex: 2 }] }],
    ['no question text', { questions: [{ ...question, questionText: ' ' }] }],
    ['the same option twice', { questions: [{ ...question, options: ['a', 'a '] }] }],
    ['a pass mark over 100', { passPercentage: 101 }],
    ['no attempts', { attemptsAllowed: 0 }],
    ['a blank id', { quizId: '  ' }],
    ['an id with a space after it', { quizId: '2 ' }],
    ['an id that is not text', { quizId: 2 }],
    ['an empty question record', { questions: [question, null] }],
    ['an explanation that is not text', { questions: [{ ...question, explanation: { a: 1 } }] }],
    ['an explanation that is false', { questions: [{ ...question, explanation: false }] }],
  ])('writes nothing when the last file has %s', async (_, broken) => {
    const db = mockDb();
    const paths = [
      write(dir, 'a.json', 'course-a', [quiz('1')]),
      write(dir, 'b.json', 'course-b', [quiz('2', broken)]),
    ];
    await expect(seed(db, paths)).rejects.toThrow(/Quiz|quiz/);
    expect(writes(db)).toBe(0);
    expect(db.lmsCourse.findUnique).not.toHaveBeenCalled();
  });

  it('refuses an empty quiz record by name, not with a crash', async () => {
    const db = mockDb();
    const path = write(dir, 'a.json', 'course-a', [quiz('1'), null]);
    await expect(seed(db, [path])).rejects.toThrow(/is empty or is not a quiz record/);
    expect(writes(db)).toBe(0);
  });

  it('writes nothing when one id is used twice, in a file or across files', async () => {
    const db = mockDb();
    const same = write(dir, 'a.json', 'course-a', [quiz('1'), quiz('1', { title: 'Other' })]);
    await expect(seed(db, [same])).rejects.toThrow(/used twice/);
    const one = write(dir, 'b.json', 'course-a', [quiz('1')]);
    const two = write(dir, 'c.json', 'course-b', [quiz('1')]);
    await expect(seed(db, [one, two])).rejects.toThrow(/used twice/);
    expect(writes(db)).toBe(0);
  });

  it('never moves a quiz from another course, even when only the last file does it', async () => {
    const db = mockDb();
    db.lmsQuiz.findUnique.mockImplementation((async ({ where }: { where: { id: string } }) =>
      where.id === '2' ? { courseId: 'course:someone-else' } : null) as never);
    const paths = [
      write(dir, 'a.json', 'course-a', [quiz('1')]),
      write(dir, 'b.json', 'course-b', [quiz('2')]),
    ];
    await expect(seed(db, paths)).rejects.toThrow(/belongs to another course/);
    expect(writes(db)).toBe(0);
  });

  it('never sends a course change for a quiz that exists', async () => {
    const db = mockDb();
    await seed(db, [write(dir, 'a.json', 'course-a', [quiz('1')])]);
    const [args] = db.lmsQuiz.upsert.mock.calls[0] as unknown as [{ update: object }];
    expect(args.update).not.toHaveProperty('courseId');
  });
});
