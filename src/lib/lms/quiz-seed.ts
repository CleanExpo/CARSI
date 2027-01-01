/**
 * Quiz seeding core for `scripts/seed-all-quizzes.ts` (`npm run db:seed-quizzes`).
 *
 * Two modes, chosen explicitly on the command line:
 *   --slug=<course-slug>  seed ONLY that course's quiz file(s). Validation and DB checks all run
 *                         before the first write, so any failure found there exits non-zero having
 *                         written nothing. The writes run in one transaction, so a failure part-way
 *                         also leaves the database as it was. If the connection is lost while the
 *                         transaction is being saved, the database is read back and the run says
 *                         whether the quizzes are there; it never guesses.
 *   --all                 the previous behaviour: every file on QUIZ_FILES, fault-tolerant (a bad
 *                         file is logged and skipped, exit code 0).
 * With neither flag the run refuses (exit 1) and writes nothing.
 *
 * Write semantics (unchanged from the original seeder):
 *   - `lms_quizzes`: upsert by the file's stable `quizId` (title, pass mark, attempts).
 *   - `lms_quiz_questions`: via `writeQuizQuestions` — unchanged questions keep their ids and only
 *     explanations are updated; any changed question set DELETES and re-creates that quiz's
 *     questions (new ids, so learners' saved quiz content versions go stale).
 *   - `lms_quiz_attempts` are never deleted or written by this module.
 *   - Quizzes in the DB that are not in the file are left alone (no pruning).
 *
 * Added guard: a quizId that already exists under a DIFFERENT course is refused rather than
 * silently re-parented by the upsert. The course is checked again from the write itself, so another
 * writer that commits in between cannot get past it.
 *
 * Lesson guard: a course completes only when every quiz attached to it is passed, so a quiz that no
 * lesson of the course opens would stop every learner. Such a file is refused.
 *
 * Draft guard: a quiz file whose `status` starts with "draft" (any case) has not been signed off.
 * Both modes refuse it unless --allow-draft is passed: --slug exits 1 having written nothing, and
 * --all logs the file as SKIPPED and carries on. This covers catalogue files on QUIZ_FILES as well
 * as files in assessment-drafts/.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  quizQuestionsAreStored,
  writeOwnedQuiz,
  writeQuizQuestions,
  type OwnedQuizWriter,
  type QuizQuestionWriter,
} from './quiz-explanation-carry';

/** Catalogue quiz files (in `data/seed/`) seeded by `--all`, and searched first for `--slug`. */
export const QUIZ_FILES = [
  'h5-bird-flu-quiz.json',
  'floor-care-quizzes.json',
  'commercial-floor-care-quiz.json',
  'ccw-truckmount.quizzes.json',
  'ccw-2-day-workshop-quiz.json',
  'water-damage-restoration-fundamentals-quiz.json',
  'mould-remediation-fundamentals-quiz.json',
  'level-3-mould-remediation-c5797369-quiz.json',
  'structural-drying-fundamentals-quiz.json',
  'category-3-sewage-black-water-remediation-quiz.json',
  'asbestos-awareness-for-restoration-technicians-quiz.json',
  'psychrometry-building-science-for-drying-quiz.json',
  'moisture-meters-readings-and-dry-standards-quiz.json',
  'introduction-to-psychrometry-and-the-drying-process-quiz.json',
  'introduction-to-mould-identification-and-remediation-quiz.json',
  'introduction-to-drying-techniques-and-equipment-quiz.json',
  'introduction-to-porous-materials-drying-quiz.json',
  'fire-smoke-damage-restoration-fundamentals-quiz.json',
  'trauma-crime-scene-decontamination-fundamentals-quiz.json',
  'carpet-cleaning-fundamentals-quiz.json',
  'timber-floor-assessment-restoration-quiz.json',
  'introduction-to-biological-contaminants-and-treatments-quiz.json',
  'introduction-to-developing-a-drying-protocol-quiz.json',
  'introduction-to-drying-difficult-materials-quiz.json',
  'introduction-to-exterior-envelope-drying-strategies-quiz.json',
  'introduction-to-hvac-systems-and-drying-strategies-quiz.json',
  'introduction-to-large-loss-drying-projects-quiz.json',
  'introduction-to-upholstery-cleaning-and-drying-quiz.json',
  'assessing-indoor-environment-conditions-quiz.json',
  'ozone-and-hydroxyl-generators-what-the-evidence-says-quiz.json',
  'asthma-and-allergy-course-quiz.json',
  'agi-essentials-small-business-quiz.json',
  'social-media-marketing-quiz.json',
  'admin-sole-trader-quiz.json',
] as const;

/** Draft quiz files live at `data/seed/assessment-drafts/<slug>.quizzes.json`. */
export const DRAFTS_DIR = 'assessment-drafts';

/**
 * True when a quiz file's `status` says it is a draft ("draft", "DRAFT — NOT SEEDED ...",
 * "draftReview", "DRAFTNOTAPPROVED"). Any status that starts with "draft" counts, whatever follows:
 * a wrong guess only means asking for --allow-draft. So does a status that is not text.
 */
export function isDraftStatus(status: unknown): boolean {
  if (status === undefined) return false;
  return typeof status !== 'string' || /^\s*draft/i.test(status);
}

function draftRefusal(path: string, status: unknown): Error {
  return new Error(
    `${path} is marked draft (status: ${status ?? 'unset'}). ` +
      'Confirm SME/founder sign-off, then re-run with --allow-draft.'
  );
}

export type QuizQuestion = {
  questionText: string;
  options: string[];
  correctIndex: number;
  points?: number;
  // Practitioner-authored "why" for a wrong answer (never generated from IICRC standard text).
  explanation?: string | null;
};

export type QuizDef = {
  quizId: string;
  lessonTitle?: string;
  title: string;
  passPercentage: number;
  attemptsAllowed: number;
  questions: QuizQuestion[];
};

export type QuizzesFile = {
  version?: number;
  status?: string;
  courseSlug: string;
  quizzes: QuizDef[];
};

export type ResolvedQuizFile = {
  path: string;
  source: 'catalogue' | 'draft';
  file: QuizzesFile;
};

type StoredQuiz = {
  courseId: string;
  title: string;
  passPercentage: number;
  attemptsAllowed: number;
};

export type QuizSeedDb = QuizQuestionWriter &
  OwnedQuizWriter & {
    /**
     * Present on the real client: the writes for one run all happen, or none do. A caller that is
     * already inside its own transaction may pass a client without it.
     */
    $transaction?<T>(
      fn: (tx: QuizSeedDb) => Promise<T>,
      options?: { maxWait?: number; timeout?: number }
    ): Promise<T>;
    lmsCourse: {
      findUnique(args: {
        where: { slug: string };
        select: { id: true };
      }): Promise<{ id: string } | null>;
    };
    lmsQuiz: {
      findUnique(args: {
        where: { id: string };
        select: { courseId: true; title: true; passPercentage: true; attemptsAllowed: true };
      }): Promise<StoredQuiz | null>;
    };
    lmsLesson: {
      findMany(args: {
        where: { contentType: 'quiz'; module: { courseId: string } };
        select: { contentBody: true };
      }): Promise<{ contentBody: string | null }[]>;
    };
  };

export type SeedArgs =
  | { mode: 'slug'; slug: string; dryRun: boolean; allowDraft: boolean }
  | {
      mode: 'all';
      dryRun: boolean;
      allowDraft: boolean;
    };

export const USAGE = [
  'Usage:',
  '  npm run db:seed-quizzes -- --slug=<course-slug> [--dry-run] [--allow-draft]',
  '  npm run db:seed-quizzes -- --all [--dry-run] [--allow-draft]',
  '',
  '  --slug=<slug>   seed only that course (non-zero exit on any failure, nothing written)',
  '  --all           seed every catalogue quiz file (fault-tolerant, always exits 0)',
  '  --dry-run       print what would be written; no database connection',
  '  --allow-draft   permit a quiz file marked draft: a catalogue file whose status starts with',
  '                  "draft", or one that exists only in data/seed/assessment-drafts/',
].join('\n');

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function parseSeedArgs(argv: readonly string[]): SeedArgs {
  let slug: string | undefined;
  let all = false;
  let dryRun = false;
  let allowDraft = false;
  for (const arg of argv) {
    if (arg.startsWith('--slug=')) {
      if (slug !== undefined) throw new Error('Pass --slug only once.');
      slug = arg.slice('--slug='.length).trim();
    } else if (arg === '--all') all = true;
    else if (arg === '--dry-run') dryRun = true;
    else if (arg === '--allow-draft') allowDraft = true;
    else throw new Error(`Unknown argument "${arg}".`);
  }
  if (slug !== undefined && all) throw new Error('Pass either --slug=<slug> or --all, not both.');
  if (slug !== undefined) {
    if (!SLUG_RE.test(slug)) throw new Error(`"${slug}" is not a valid course slug.`);
    return { mode: 'slug', slug, dryRun, allowDraft };
  }
  if (all) return { mode: 'all', dryRun, allowDraft };
  throw new Error(
    'Refusing to run: pass --slug=<course-slug> to seed one course, or --all to re-write every catalogue quiz.'
  );
}

function isQuizzesFile(value: unknown): value is QuizzesFile {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.courseSlug === 'string' && Array.isArray(v.quizzes);
}

export function loadQuizzesFile(path: string): QuizzesFile {
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isQuizzesFile(parsed)) {
    throw new Error(`${path} is not in the expected quizzes-file shape`);
  }
  return parsed;
}

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;

const isWhole = (value: unknown, min: number, max: number): boolean =>
  Number.isInteger(value) && (value as number) >= min && (value as number) <= max;

/** Throws on the first problem; called for the whole file before any write. */
export function validateQuizzesFile(file: QuizzesFile, label: string): void {
  if (file.quizzes.length === 0) throw new Error(`${label} has no quizzes.`);
  for (const quiz of file.quizzes) {
    if (typeof quiz !== 'object' || quiz === null) {
      throw new Error(`${label}: a quiz is empty or is not a quiz record.`);
    }
    if (!isText(quiz.quizId) || quiz.quizId !== quiz.quizId.trim()) {
      throw new Error(`${label}: a quiz has no quizId, or its quizId has spaces around it.`);
    }
    if (!isText(quiz.title)) throw new Error(`${label}: quiz ${quiz.quizId} has no title.`);
    if (!isWhole(quiz.passPercentage, 1, 100)) {
      throw new Error(`Quiz "${quiz.title}" needs a whole pass mark from 1 to 100.`);
    }
    if (!isWhole(quiz.attemptsAllowed, 1, 1000)) {
      throw new Error(`Quiz "${quiz.title}" needs a whole number of attempts, 1 or more.`);
    }
    if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      throw new Error(`Quiz "${quiz.title}" has no questions.`);
    }
    quiz.questions.forEach((q) => {
      if (typeof q !== 'object' || q === null) {
        throw new Error(`Quiz "${quiz.title}" has an empty question record.`);
      }
      // Null or a blank string removes a saved explanation on purpose. Anything else that is not
      // text is a mistake in the file, and must not remove one.
      if (
        q.explanation !== undefined &&
        q.explanation !== null &&
        typeof q.explanation !== 'string'
      ) {
        throw new Error(`Quiz "${quiz.title}" has an explanation that is not text.`);
      }
      if (!Array.isArray(q.options) || q.options.length < 2) {
        throw new Error(`Quiz "${quiz.title}" has a question with fewer than 2 options.`);
      }
      if (!isText(q.questionText)) {
        throw new Error(`Quiz "${quiz.title}" has a question with no text.`);
      }
      if (!q.options.every(isText)) {
        throw new Error(`Quiz "${quiz.title}" has an option with no text.`);
      }
      if (new Set(q.options.map((o) => o.trim())).size !== q.options.length) {
        throw new Error(`Quiz "${quiz.title}" has a question with the same option twice.`);
      }
      if (!isWhole(q.correctIndex, 0, q.options.length - 1)) {
        throw new Error(`Quiz "${quiz.title}" has a correctIndex that is missing or out of range.`);
      }
      if (q.points !== undefined && !isWhole(q.points, 1, 1000)) {
        throw new Error(`Quiz "${quiz.title}" has a question whose points are not a whole number.`);
      }
    });
  }
  assertUniqueQuizIds([{ path: label, file }]);
}

/** Everything that can be checked without a database. The preview and the write both use it. */
function validateBatch(files: readonly { path: string; file: QuizzesFile }[]): void {
  for (const { path, file } of files) validateQuizzesFile(file, path);
  assertUniqueQuizIds(files);
}

/** Two quizzes with one id would overwrite each other, within a file or across a batch. */
function assertUniqueQuizIds(files: readonly { path: string; file: QuizzesFile }[]): void {
  const seen = new Map<string, string>();
  for (const { path, file } of files) {
    for (const { quizId } of file.quizzes) {
      const key = String(quizId).trim().toLowerCase();
      const first = seen.get(key);
      if (first !== undefined) {
        throw new Error(`Quiz id ${quizId} is used twice (in ${first} and ${path}).`);
      }
      seen.set(key, path);
    }
  }
}

/**
 * A slug resolves the same way `--all` does: a catalogue file on QUIZ_FILES whose `courseSlug`
 * matches. Only when no catalogue file matches is the draft `assessment-drafts/<slug>.quizzes.json`
 * considered — drafts for catalogue courses carry DIFFERENT quizIds, so seeding one would add a
 * second quiz to the course rather than update the live one.
 */
export function resolveQuizFilesForSlug(
  slug: string,
  seedDir: string,
  opts: { allowDraft: boolean }
): ResolvedQuizFile[] {
  const matches: ResolvedQuizFile[] = [];
  for (const name of QUIZ_FILES) {
    const path = join(seedDir, name);
    const file = loadQuizzesFile(path);
    if (file.courseSlug === slug) matches.push({ path, source: 'catalogue', file });
  }
  if (matches.length > 0) {
    if (!opts.allowDraft) {
      const draft = matches.find((m) => isDraftStatus(m.file.status));
      if (draft) throw draftRefusal(draft.path, draft.file.status);
    }
    return matches;
  }

  const draftPath = join(seedDir, DRAFTS_DIR, `${slug}.quizzes.json`);
  if (!existsSync(draftPath)) {
    throw new Error(
      `No quiz file for course "${slug}": not on QUIZ_FILES and no ${DRAFTS_DIR}/${slug}.quizzes.json.`
    );
  }
  const file = loadQuizzesFile(draftPath);
  if (file.courseSlug !== slug) {
    throw new Error(`${draftPath} declares courseSlug "${file.courseSlug}", not "${slug}".`);
  }
  if (!opts.allowDraft) {
    throw new Error(
      `Course "${slug}" has only a DRAFT quiz (${draftPath}, status: ${file.status ?? 'unset'}). ` +
        'Confirm SME/founder sign-off, then re-run with --allow-draft.'
    );
  }
  return [{ path: draftPath, source: 'draft', file }];
}

export function describeQuizzesFile(resolved: ResolvedQuizFile): string[] {
  const { file, path, source } = resolved;
  const lines = [`${path} [${source}${file.status ? `, status: ${file.status}` : ''}]`];
  for (const quiz of file.quizzes) {
    lines.push(
      `  quiz ${quiz.quizId} "${quiz.title}": ${quiz.questions.length} question(s), ` +
        `pass ${quiz.passPercentage}%, ${quiz.attemptsAllowed} attempt(s)`
    );
  }
  return lines;
}

/** `opened`: what the quiz lessons of the file's course hold, which is the id of the quiz each opens. */
function refuseUnopened(file: QuizzesFile, opened: readonly (string | null | undefined)[]): void {
  const ids = new Set(opened.map((id) => id?.trim().toLowerCase()));
  const quiz = file.quizzes.find((q) => !ids.has(q.quizId.toLowerCase()));
  if (!quiz) return;
  throw new Error(
    `No lesson in "${file.courseSlug}" opens quiz ${quiz.quizId} ("${quiz.title}"). Learners ` +
      'would have to pass a quiz they cannot open, so the course could never be completed. ' +
      'The course needs a quiz lesson for it first.'
  );
}

const storedQuizSelect = {
  courseId: true,
  title: true,
  passPercentage: true,
  attemptsAllowed: true,
} as const;

/**
 * The course a file writes to. Throws if it is missing, if a quiz id belongs to another course, or
 * if no lesson of the course opens one of the quizzes.
 */
async function resolveTarget(db: QuizSeedDb, file: QuizzesFile): Promise<string> {
  const course = await db.lmsCourse.findUnique({
    where: { slug: file.courseSlug },
    select: { id: true },
  });
  if (!course) {
    throw new Error(
      `Course "${file.courseSlug}" not found — run\n` +
        `  npm run db:seed-courses -- --slug=${file.courseSlug} --apply\n` +
        `first. (db:seed-courses is a dry run without --apply.)`
    );
  }
  const lessons = await db.lmsLesson.findMany({
    where: { contentType: 'quiz', module: { courseId: course.id } },
    select: { contentBody: true },
  });
  refuseUnopened(
    file,
    lessons.map((l) => l.contentBody)
  );
  for (const quiz of file.quizzes) {
    const existing = await db.lmsQuiz.findUnique({
      where: { id: quiz.quizId },
      select: storedQuizSelect,
    });
    if (existing && existing.courseId !== course.id) {
      throw new Error(
        `Quiz ${quiz.quizId} already belongs to another course; refusing to move it to "${file.courseSlug}".`
      );
    }
  }
  return course.id;
}

/** The save was sent, the answer was lost, and the database does not (or cannot) show the quizzes. */
export class QuizSaveUnknownError extends Error {
  constructor(cause: unknown) {
    super(
      'The connection was lost while the quizzes were being saved, so they may or may not have ' +
        'been written. Check the course, then run this again: a repeat run is safe. ' +
        `(${cause instanceof Error ? cause.message : String(cause)})`
    );
    this.name = 'QuizSaveUnknownError';
  }
}

/**
 * The database check for a quiz no lesson opens comes too late when the course is loaded first and
 * its quiz second. So the preview of one course looks in the catalogue it will be loaded from.
 */
function refuseUnopenedInCatalogue(seedDir: string, files: readonly { file: QuizzesFile }[]): void {
  const path = join(seedDir, 'courses-catalog.json');
  if (!existsSync(path)) return;
  const { courses } = JSON.parse(readFileSync(path, 'utf8')) as {
    courses: {
      slug: string;
      modules?: { lessons: { contentType: string; contentBody?: string | null }[] }[];
    }[];
  };
  for (const { file } of files) {
    const course = courses.find((c) => c.slug === file.courseSlug);
    if (!course) continue;
    const opened = (course.modules ?? [])
      .flatMap((m) => m.lessons)
      .filter((l) => l.contentType === 'quiz')
      .map((l) => l.contentBody);
    refuseUnopened(file, opened);
  }
}

/** What to tell the operator about the database after a failed write. */
const afterFailure = (e: unknown): string =>
  e instanceof QuizSaveUnknownError ? '' : ' Nothing was written.';

/** True when the database holds every quiz in the files, word for word. */
async function filesAreStored(
  db: QuizSeedDb,
  files: readonly { file: QuizzesFile }[]
): Promise<boolean> {
  for (const { file } of files) {
    const course = await db.lmsCourse.findUnique({
      where: { slug: file.courseSlug },
      select: { id: true },
    });
    for (const quiz of file.quizzes) {
      const row = await db.lmsQuiz.findUnique({
        where: { id: quiz.quizId },
        select: storedQuizSelect,
      });
      if (
        !course ||
        row?.courseId !== course.id ||
        row.title !== quiz.title ||
        row.passPercentage !== quiz.passPercentage ||
        row.attemptsAllowed !== quiz.attemptsAllowed ||
        !(await quizQuestionsAreStored(db, quiz.quizId, quiz.questions))
      ) {
        return false;
      }
    }
  }
  return true;
}

/**
 * The only writer of quiz files. Every file, course and quiz owner is checked before the first
 * write, and the writes run in one transaction, so a failure leaves the database as it was. The one
 * exception is a lost answer to the final save: see QuizSaveUnknownError.
 */
async function writeQuizFiles(
  db: QuizSeedDb,
  files: readonly { path: string; file: QuizzesFile }[]
): Promise<number> {
  validateBatch(files);

  let writesDone = false;
  const write = async (tx: QuizSeedDb): Promise<number> => {
    const targets: { file: QuizzesFile; courseId: string }[] = [];
    for (const { file } of files) targets.push({ file, courseId: await resolveTarget(tx, file) });
    let seeded = 0;
    for (const { file, courseId } of targets) {
      for (const quiz of file.quizzes) {
        const settings = {
          title: quiz.title,
          passPercentage: quiz.passPercentage,
          attemptsAllowed: quiz.attemptsAllowed,
        };
        await writeOwnedQuiz(tx, {
          id: quiz.quizId,
          courseId,
          create: settings,
          update: settings,
        });
        // Unchanged questions keep their ids; authored explanations are never erased.
        await writeQuizQuestions(tx, quiz.quizId, quiz.questions);
        seeded += 1;
      }
    }
    writesDone = true;
    return seeded;
  };
  if (!db.$transaction) return write(db);
  try {
    return await db.$transaction(write, { maxWait: 10_000, timeout: 120_000 });
  } catch (e) {
    // Before the writes finished, a failure always undoes them. After that only the save itself was
    // left, and its answer can be lost although the save went through.
    if (!writesDone) throw e;
    const stored = await filesAreStored(db, files).catch(() => false);
    if (stored) return files.reduce((n, { file }) => n + file.quizzes.length, 0);
    throw new QuizSaveUnknownError(e);
  }
}

/** Validates the file and every DB precondition, then writes. Returns quizzes written. */
export async function seedQuizzesFile(
  db: QuizSeedDb,
  file: QuizzesFile,
  label: string
): Promise<number> {
  return writeQuizFiles(db, [{ path: label, file }]);
}

/**
 * What each single-purpose seed script runs: preflight on every file, then one all-or-nothing
 * write. A draft is refused unless `argv` holds --allow-draft.
 */
export async function seedQuizPaths(
  db: QuizSeedDb,
  paths: readonly string[],
  argv: readonly string[]
): Promise<{ quizzes: number; courses: string[] }> {
  const files = preflightQuizFiles(paths, { allowDraft: argv.includes('--allow-draft') });
  const quizzes = await writeQuizFiles(db, files);
  return { quizzes, courses: files.map(({ file }) => file.courseSlug) };
}

/**
 * The check every script that writes quizzes runs first, on ALL its files, before it touches the
 * database: right shape, nothing broken, and not an unsigned draft. Anything under
 * assessment-drafts/ is a draft whatever its status says.
 */
export function preflightQuizFiles(
  paths: readonly string[],
  opts: { allowDraft: boolean }
): { path: string; file: QuizzesFile }[] {
  const files = paths.map((path) => {
    const file = loadQuizzesFile(path);
    const isDraft = isDraftStatus(file.status) || path.split(/[\\/]/).includes(DRAFTS_DIR);
    if (isDraft && !opts.allowDraft) throw draftRefusal(path, file.status);
    validateQuizzesFile(file, path);
    return { path, file };
  });
  assertUniqueQuizIds(files);
  return files;
}

export type RunDeps = {
  seedDir: string;
  /** Called only for a real (non-dry-run) write, after every file has resolved and validated. */
  getDb: () => Promise<QuizSeedDb>;
  log: (msg: string) => void;
  error: (msg: string) => void;
};

/** Returns the process exit code. */
export async function runQuizSeed(argv: readonly string[], deps: RunDeps): Promise<number> {
  let args: SeedArgs;
  try {
    args = parseSeedArgs(argv);
  } catch (e) {
    deps.error(`${e instanceof Error ? e.message : String(e)}\n\n${USAGE}`);
    return 1;
  }

  if (args.mode === 'slug') {
    let resolved: ResolvedQuizFile[];
    try {
      resolved = resolveQuizFilesForSlug(args.slug, deps.seedDir, args);
      validateBatch(resolved);
      refuseUnopenedInCatalogue(deps.seedDir, resolved);
    } catch (e) {
      deps.error(`✗ ${e instanceof Error ? e.message : String(e)} Nothing was written.`);
      return 1;
    }
    for (const r of resolved) describeQuizzesFile(r).forEach((l) => deps.log(l));
    if (args.dryRun) {
      deps.log(`Dry run: nothing written for "${args.slug}" (course existence not checked).`);
      return 0;
    }
    try {
      const db = await deps.getDb();
      const total = await writeQuizFiles(db, resolved);
      deps.log(`✓ Seeded ${total} quiz(zes) for "${args.slug}".`);
      return 0;
    } catch (e) {
      deps.error(`✗ ${args.slug}: ${e instanceof Error ? e.message : String(e)}${afterFailure(e)}`);
      return 1;
    }
  }

  // --all: original fault-tolerant behaviour — a bad file is logged and skipped, exit 0.
  let ok = 0;
  let failed = 0;
  let unconfirmed = 0;
  let db: QuizSeedDb | undefined;
  const taken: { path: string; file: QuizzesFile }[] = [];
  for (const name of QUIZ_FILES) {
    const path = join(deps.seedDir, name);
    let file: QuizzesFile | undefined;
    try {
      file = loadQuizzesFile(path);
      if (!args.allowDraft && isDraftStatus(file.status)) throw draftRefusal(name, file.status);
      validateQuizzesFile(file, name);
      assertUniqueQuizIds([...taken, { path: name, file }]);
      if (args.dryRun) {
        refuseUnopenedInCatalogue(deps.seedDir, [{ file }]);
        taken.push({ path: name, file });
        describeQuizzesFile({ path, source: 'catalogue', file }).forEach((l) => deps.log(l));
        continue;
      }
      db ??= await deps.getDb();
      const seeded = await seedQuizzesFile(db, file, name);
      // Only a file that was written holds its ids: a refused one must not block a good one.
      taken.push({ path: name, file });
      ok += seeded;
      deps.log(`✓ ${name}: seeded ${seeded} quiz(zes).`);
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      if (e instanceof QuizSaveUnknownError) {
        if (file) taken.push({ path: name, file });
        unconfirmed += 1;
        deps.error(`✗ ${name}: NOT CONFIRMED — ${why}`);
      } else {
        failed += 1;
        deps.error(`✗ ${name}: SKIPPED — ${why}`);
      }
    }
  }
  deps.log(
    args.dryRun
      ? `Dry run: nothing written (${QUIZ_FILES.length - failed} file(s) valid, ${failed} invalid).`
      : `Quiz seed complete: ${ok} quiz(zes) seeded, ${failed} file(s) skipped` +
          (unconfirmed > 0 ? `, ${unconfirmed} file(s) NOT CONFIRMED (see above).` : '.')
  );
  return 0;
}
