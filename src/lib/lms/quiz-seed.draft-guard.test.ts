/**
 * A catalogue quiz file that says it is a draft (status "draft", or any status that starts with
 * "DRAFT") must not reach the database unless the operator passes --allow-draft. Before this guard
 * only files in data/seed/assessment-drafts/ were checked, so `--all` and `--slug` wrote catalogue
 * drafts such as the timber floor final check (status "draft", "SME review required before
 * seeding") without a word.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
  QUIZ_FILES,
  isDraftStatus,
  preflightQuizFiles,
  runQuizSeed,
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

function mockDb() {
  return {
    lmsCourse: {
      findUnique: vi.fn(async ({ where }: { where: { slug: string } }) => ({
        id: `course:${where.slug}`,
      })),
    },
    lmsQuiz: {
      findUnique: vi.fn(async () => null),
      upsert: vi.fn(async () => ({})),
    },
    lmsQuizQuestion: {
      findMany: vi.fn(async () => []),
      deleteMany: vi.fn(async () => ({ count: 0 })),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
    },
  };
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

describe('isDraftStatus', () => {
  it('reads "draft" in any case at the start of the status as a draft', () => {
    expect(isDraftStatus('draft')).toBe(true);
    expect(isDraftStatus('DRAFT — NOT SEEDED — SME/FOUNDER SIGN-OFF REQUIRED')).toBe(true);
    expect(isDraftStatus(' Draft v1')).toBe(true);
    expect(isDraftStatus('draft-v1')).toBe(true);
    expect(isDraftStatus('draft_review')).toBe(true);
  });
  it('does not treat approved, unset or other words as a draft', () => {
    expect(isDraftStatus(undefined)).toBe(false);
    expect(isDraftStatus('approved')).toBe(false);
    expect(isDraftStatus('drafted-and-approved')).toBe(false);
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

  it('treats anything kept in assessment-drafts/ as a draft', () => {
    const names = readdirSync(join(SEED_DIR, 'assessment-drafts')).filter((n) =>
      n.endsWith('.json')
    );
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) {
      const path = join(SEED_DIR, 'assessment-drafts', n);
      expect(() => preflightQuizFiles([path], { allowDraft: false }), n).toThrow(/draft/);
    }
  });

  it('runs before the first use of the database in each script', () => {
    const dir = join(process.cwd(), 'scripts');
    const writers = readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .map((f) => [f, readFileSync(join(dir, f), 'utf8')] as const)
      .filter(([, src]) => /writeQuizQuestions\(/.test(src));
    expect(writers.length).toBeGreaterThanOrEqual(4);
    for (const [name, src] of writers) {
      const main = src.slice(src.indexOf('async function main()'));
      const check = main.indexOf('preflightQuizFiles(');
      const use = main.search(/prisma\.lms|findCourseId\(|seedFile\(/);
      expect(check, name).toBeGreaterThan(-1);
      expect(check, name).toBeLessThan(use);
    }
  });
});
