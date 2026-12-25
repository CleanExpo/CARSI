#!/usr/bin/env node
/**
 * check-quiz-option-balance.mjs — quiz options must not give the answer away by their shape.
 *
 * Rule (teach method, founder directive 19/10/2026): every option in a question has the SAME
 * number of words, and close to the same number of characters, so a learner cannot pick the
 * longest or most qualified option and be right. Also flags a correct answer that sits in the
 * same position for every question in a quiz, or whose positions repeat in a fixed cycle
 * (e.g. 0,1,2,3,0,1,2,3…), because a learner can game either pattern.
 *
 * Scans every *-quiz.json and *.quizzes.json file in data/seed, in data/seed/assessment-drafts
 * (quizzes under assessment review) and in each data/courses/<slug>/v1-draft (draft courses,
 * GP-718). Also flags duplicate options. Advisory by default (exit 0, like
 * check-course-completeness) because older quizzes predate the rule. Pass
 * --enforce=<courseSlug,...|all> to exit 1 when a quiz for those courses breaks the rule.
 *
 * Usage: node scripts/check-quiz-option-balance.mjs [--enforce=<slugs|all>] [--json]
 */
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SEED_DIR = 'data/seed';
const DRAFTS_ROOT = 'data/courses';
/** Quizzes written for courses still in assessment review (Wave 2 and later). */
const ASSESSMENT_DRAFTS_DIR = 'data/seed/assessment-drafts';
/** Characters may differ by at most this share of the longest option, or by MIN_CHAR_SLACK. */
export const CHAR_TOLERANCE = 0.4;
export const MIN_CHAR_SLACK = 8;

/** Visible text of an option: tags stripped, entities collapsed to one character. */
export function visibleText(s) {
  return String(s)
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;|&#\d+;/gi, 'x')
    .replace(/\s+/g, ' ')
    .trim();
}

export const wordCount = (s) => (visibleText(s) ? visibleText(s).split(' ').length : 0);

/** Problems with one question's options: [] when balanced. */
export function questionProblems(options) {
  const out = [];
  if (!Array.isArray(options) || options.length < 2) return ['fewer than 2 options'];
  const seen = options.map((o) => visibleText(o).toLowerCase());
  if (new Set(seen).size !== seen.length) out.push('duplicate options');
  const words = options.map(wordCount);
  if (new Set(words).size !== 1) out.push(`word counts differ: ${words.join('/')}`);
  const chars = options.map((o) => visibleText(o).length);
  const max = Math.max(...chars);
  const min = Math.min(...chars);
  if (max - min > Math.max(MIN_CHAR_SLACK, Math.ceil(max * CHAR_TOLERANCE))) {
    out.push(`character lengths differ too much: ${chars.join('/')}`);
  }
  return out;
}

/**
 * Shortest period p (2 <= p <= n/2) with which the answer positions repeat strictly, i.e. every
 * position equals the one p questions earlier; 0 when there is none. A constant sequence
 * (period 1) is reported separately.
 */
export function answerCycle(positions) {
  const n = positions.length;
  for (let p = 2; p <= Math.floor(n / 2); p++) {
    if (positions.every((v, i) => i < p || v === positions[i - p])) return p;
  }
  return 0;
}

/** Problems with one quiz: per-question shape plus a constant or cyclic answer position. */
export function quizProblems(quiz) {
  const out = [];
  const qs = quiz.questions || [];
  qs.forEach((q, i) => {
    for (const p of questionProblems(q.options)) out.push(`Q${i + 1}: ${p}`);
  });
  if (qs.length >= 4 && new Set(qs.map((q) => q.correctIndex)).size === 1) {
    out.push(`every correct answer is option ${qs[0].correctIndex}`);
  } else if (qs.length >= 4) {
    const positions = qs.map((q) => q.correctIndex);
    const p = answerCycle(positions);
    if (p)
      out.push(`correct answers repeat in a cycle of ${p}: ${positions.slice(0, p).join(',')}`);
  }
  return out;
}

/**
 * Folders to scan: data/seed (promoted courses), data/seed/assessment-drafts (quizzes under
 * assessment review; data/seed is read non-recursively, so these were skipped silently until
 * VERDICT-1490 ruling 5) and every data/courses/<slug>/v1-draft, where new courses are built
 * before promotion (GP-718). Both kinds of draft count as source 'draft'.
 */
export function quizDirs() {
  const dirs = [{ dir: SEED_DIR, source: 'seed' }];
  if (existsSync(ASSESSMENT_DRAFTS_DIR)) dirs.push({ dir: ASSESSMENT_DRAFTS_DIR, source: 'draft' });
  let courses = [];
  try {
    courses = readdirSync(DRAFTS_ROOT, { withFileTypes: true }).filter((d) => d.isDirectory());
  } catch {
    courses = [];
  }
  for (const c of courses) {
    const draft = join(DRAFTS_ROOT, c.name, 'v1-draft');
    if (existsSync(draft)) dirs.push({ dir: draft, source: 'draft' });
  }
  return dirs;
}

function loadQuizFiles() {
  const out = [];
  const unreadable = [];
  for (const { dir, source } of quizDirs()) {
    const files = readdirSync(dir).filter(
      (f) => f.endsWith('-quiz.json') || f.endsWith('.quizzes.json')
    );
    for (const f of files) {
      // Seed files keep their bare name in the report, as before; draft files show their path.
      const label = source === 'seed' ? f : join(dir, f);
      let data;
      try {
        data = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      } catch (e) {
        unreadable.push(`${label}: ${e.message}`);
        continue;
      }
      const slug = data.courseSlug || f.replace(/(-quiz|\.quizzes)\.json$/, '');
      for (const quiz of data.quizzes || []) out.push({ file: label, slug, quiz, source });
    }
  }
  return { quizzes: out, unreadable };
}

/**
 * True when this module is the entry point. Node resolves symlinks for the main module, so
 * import.meta.url holds the real path while argv[1] may be a symlinked one (/tmp ->
 * /private/tmp on macOS); comparing them raw skipped the CLI and exited 0 silently.
 */
function isEntryPoint() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (isEntryPoint()) {
  const args = process.argv.slice(2);
  const enforceArg = (args.find((a) => a.startsWith('--enforce=')) || '').slice(
    '--enforce='.length
  );
  const enforceAll = enforceArg === 'all';
  const enforceSet = new Set(
    enforceArg
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const { quizzes, unreadable } = loadQuizFiles();
  if (unreadable.length) {
    console.error(
      `check-quiz-option-balance: cannot read ${unreadable.length} quiz file(s) — refusing to report a pass.`
    );
    for (const u of unreadable) console.error(`  - ${u}`);
    process.exit(2);
  }
  if (quizzes.length === 0) {
    console.error('check-quiz-option-balance: scanned 0 quizzes — refusing to report a pass.');
    process.exit(2);
  }
  const known = new Set(quizzes.map((q) => q.slug));
  const missing = enforceAll ? [] : [...enforceSet].filter((s) => !known.has(s));
  if (missing.length) {
    console.error(
      `check-quiz-option-balance: no quiz found for enforced slug(s): ${missing.join(', ')}`
    );
    process.exit(2);
  }
  let failing = 0;
  const report = [];
  for (const { file, slug, quiz, source } of quizzes) {
    const problems = quizProblems(quiz);
    const enforced = enforceAll || enforceSet.has(slug);
    if (problems.length && enforced) failing += 1;
    report.push({ file, source, slug, quiz: quiz.title, enforced, problems });
  }
  const drafts = report.filter((r) => r.source === 'draft').length;
  if (args.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    // Failures last, beside the summary: course-doctor shows only the end of this report.
    const failed = (r) => r.enforced && r.problems.length > 0;
    for (const r of [...report.filter((x) => !failed(x)), ...report.filter(failed)]) {
      const tag = r.problems.length ? (r.enforced ? 'FAIL' : 'advisory') : 'ok';
      console.log(
        `${tag.padEnd(8)} ${r.file} (${r.problems.length} problem${r.problems.length === 1 ? '' : 's'})`
      );
      if (r.enforced) for (const p of r.problems) console.log(`         - ${p}`);
    }
    console.log(
      `scanned ${report.length} quizzes (${report.length - drafts} seed, ${drafts} draft); ${failing} enforced quiz(zes) failing`
    );
  }
  // Not process.exit(): that cuts off a long report when it is piped.
  process.exitCode = failing ? 1 : 0;
}
