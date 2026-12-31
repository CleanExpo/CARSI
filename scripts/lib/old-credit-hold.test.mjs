// Run: node --test scripts/lib/old-credit-hold.test.mjs
// No database is touched: the address cannot exist, and the refusal comes first.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import ts from 'typescript';

import { oldCreditEnds, requireIdsInCourse } from './old-credit-hold.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { approvals } = JSON.parse(readFileSync(join(root, 'data/seed/cec-approvals.json'), 'utf8'));
const HELD = [
  'introduction-to-porous-materials-drying',
  'introduction-to-drying-techniques-and-equipment',
  'introduction-to-mould-identification-and-remediation',
  'introduction-to-psychrometry-and-the-drying-process',
];
const folders = [];
const tempFolder = () => {
  folders.push(mkdtempSync(join(tmpdir(), 'old-credit-')));
  return folders.at(-1);
};
after(() => folders.forEach((dir) => rmSync(dir, { recursive: true, force: true })));
const emptyEnv = join(tempFolder(), 'empty.env');
writeFileSync(emptyEnv, '');

// No key for a paid or outside service reaches a script under test.
const NO_KEYS = { ELEVENLABS_API_KEY: '', CLOUDINARY_URL: '', CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '' };

/** Runs a loader with its clock set, so the test gives the same answer on any day. */
function run(script, args, at, databaseUrl = 'postgresql://u:x@old-credit-test.invalid:1/none') {
  const clock =
    `const R = Date; const at = R.parse('${at}');` +
    'globalThis.Date = class extends R { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } };';
  const r = spawnSync(
    process.execPath,
    ['--import', `data:text/javascript,${encodeURIComponent(clock)}`, '--import', 'tsx', join(root, 'scripts', script), ...args],
    { cwd: root, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ...NO_KEYS, DATABASE_URL: databaseUrl, DOTENV_CONFIG_PATH: emptyEnv } }
  );
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

/**
 * The script went on to open its database, so the hold let it through. Without this, a script that
 * stopped for some other reason would look the same as one the hold let through.
 */
const reachedDatabase = (r, host = 'old-credit-test.invalid') => {
  assert.doesNotMatch(r.out, /still earns IICRC credit/);
  assert.ok(r.out.includes(`Can't reach database server at ${host}`), r.out);
};

test('the four rewritten courses are held until 00:00 UTC on 3 January 2027, and not after', () => {
  for (const slug of HELD) {
    assert.equal(oldCreditEnds(approvals, slug, new Date('2027-01-02T23:59:59Z')), '2027-01-03', slug);
    assert.equal(oldCreditEnds(approvals, ` ${slug.toUpperCase()} `, new Date('2027-01-02T23:59:59Z')), '2027-01-03');
    assert.equal(oldCreditEnds(approvals, slug, new Date('2027-01-03T00:00:00Z')), null, slug);
  }
});

test('an approved course, an unknown course and a course with no old approval are not held', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  assert.equal(oldCreditEnds(approvals, 'introduction-to-structural-drying-concepts', now), null);
  assert.equal(oldCreditEnds(approvals, 'no-such-course', now), null);
  assert.equal(oldCreditEnds([{ slug: 'a', status: 'not_submitted' }], 'a', now), null);
});

test('the last end date counts, and an unreadable date holds the course', () => {
  const now = new Date('2027-01-05T00:00:00Z');
  const entry = (...ends) => [{ slug: 'a', status: 'submitted', priorPeriods: ends.map((expiresAt) => ({ expiresAt })) }];
  assert.equal(oldCreditEnds(entry('2024-01-01', '2027-02-01'), 'a', now), '2027-02-01');
  assert.equal(oldCreditEnds(entry('soon'), 'a', now), 'soon');
  for (const odd of ['2020-1-3', '2020-02-30']) assert.equal(oldCreditEnds(entry(odd), 'a', now), odd);
  for (const missing of [undefined, null, '', '  ', ['2020-01-03']]) {
    assert.equal(oldCreditEnds(entry(missing), 'a', now), 'an unknown date', JSON.stringify(missing));
    assert.equal(oldCreditEnds(entry('2024-01-01', missing), 'a', now), 'an unknown date');
  }
});

test('a course listed twice is held whichever entry comes first', () => {
  const twice = [{ slug: 'a', status: 'not_submitted' }, { slug: 'a', status: 'not_submitted', priorPeriods: [{ expiresAt: '2027-01-03' }] }];
  for (const order of [twice, [...twice].reverse()]) {
    assert.equal(oldCreditEnds(order, 'a', new Date('2026-12-31T00:00:00Z')), '2027-01-03');
  }
});

test('a new approval lifts the hold only once it has started, and an unreadable list holds the course', () => {
  const now = new Date('2026-12-31T00:00:00Z');
  const approved = (approvedAt) => [{ slug: 'a', status: 'approved', approvedAt, priorPeriods: [{ expiresAt: '2027-01-03' }] }];
  assert.equal(oldCreditEnds(approved('2026-12-31'), 'a', now), null);
  for (const start of ['2027-01-01', '', null, undefined, 'soon', '2026-2-3', ['2020-01-03']]) {
    assert.equal(oldCreditEnds(approved(start), 'a', now), '2027-01-03', String(start));
  }
  for (const odd of [{}, 'soon', 7, true, [null], ['2020-01-01']]) {
    assert.equal(oldCreditEnds([{ slug: 'a', status: 'not_submitted', priorPeriods: odd }], 'a', now), 'an unknown date', JSON.stringify(odd));
  }
});

/**
 * WHICH SCRIPTS: any that names a lesson, module, quiz or question table, nests one in a course
 * write, uses a shared writer or lesson SQL, or deletes a course (its lessons go with it).
 */
const TOUCHES_LESSONS =
  /lms(Lesson|Module|Quiz|QuizQuestion)\b|\b(modules|lessons|quizzes|questions)\s*:\s*\{\s*(create|update|upsert|connectOrCreate|connect|disconnect|delete|set)|lmsCourse\s*\.\s*delete|lms_(lessons|modules|quiz)|(DELETE\s+FROM|TRUNCATE)[^;]{0,40}lms_courses|writeQuizQuestions|runQuizSeed|seedQuizzesFile|applyOptimizedCourseDraft|applyKnowledgeCheck|admin-courses-service['"]/i;
const WRITE_CALL = /^(create|update|upsert|delete)(Many|ManyAndReturn)?$/;
const SHARED_WRITER = /^(writeQuizQuestions|runQuizSeed|seedQuizzesFile|applyOptimizedCourseDraft|applyKnowledgeCheck)$/;
const NESTED = /\b(modules|lessons|quizzes|questions)\s*:\s*\{\s*(create|update|upsert|connectOrCreate|connect|disconnect|delete|set)/;
const HOLD = /^require(OldCreditEnded|LocalDatabase)$/;
const LESSON_TABLE = /^lms(Lesson|Module|Quiz|QuizQuestion)$/;
const LESSON_SQL = /\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM|TRUNCATE|COPY|ALTER\s+TABLE)\b[^;]{0,40}\blms_(lessons|modules|quiz|courses)/i;

/**
 * THE ORDER: follows a script from its top level, stepping into each of its own functions where it
 * is called, and says whether it meets the hold before the first lesson write. Returns 'held',
 * 'write first' or 'no write seen'.
 *
 * What it cannot see: whether an `if` round the hold is the right one, the course names given to
 * the hold, a write inside an imported helper not named in SHARED_WRITER, a method of the script's
 * own class or object, a table or method reached through a variable or a computed name, a nested
 * write kept in a variable and named inside `data`, and SQL built from parts. The spawned tests below cover each
 * script's real refusal; a new helper that writes lessons must be added to SHARED_WRITER.
 */
function holdOrder(source) {
  const file = ts.createSourceFile('script.ts', source, ts.ScriptTarget.Latest, true);
  const functions = new Map();
  const collect = (node) => {
    if (ts.isFunctionDeclaration(node) && node.name && node.body) functions.set(node.name.text, node.body);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer &&
        (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
      functions.set(node.name.text, node.initializer.body);
    }
    ts.forEachChild(node, collect);
  };
  collect(file);
  const plain = (node) =>
    ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isNonNullExpression(node) ? plain(node.expression) : node;
  /** Everything a write is given is spelt out in the call, so its text can be read. */
  const speltOut = (call) => {
    const data = call.arguments[0];
    if (!data || !ts.isObjectLiteralExpression(data)) return false;
    return data.properties.every((p) => ts.isPropertyAssignment(p) && (!/^(data|create|update)$/.test(p.name.getText()) || (ts.isObjectLiteralExpression(p.initializer) && !p.initializer.properties.some(ts.isSpreadAssignment))));
  };
  const active = new Set();
  /** The first thing this code does: 'held', 'write first', or undefined for neither. */
  const first = (node) => {
    if (ts.isFunctionDeclaration(node)) return undefined; // read where it is called
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && functions.get(node.name.text) === node.initializer?.body && node.initializer) return undefined;
    if (ts.isIdentifier(node) && functions.has(node.text) && !active.has(node.text) &&
        !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) && !ts.isPropertyAssignment(node.parent)) {
      active.add(node.text);
      const result = first(functions.get(node.text));
      active.delete(node.text);
      return result;
    }
    if ((ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) && LESSON_SQL.test(node.getText())) return 'write first';
    // What a call is given runs before the call itself.
    const parts = [];
    ts.forEachChild(node, (child) => void parts.push(child));
    for (const part of parts) {
      const result = first(part);
      if (result) return result;
    }
    if (!ts.isCallExpression(node)) return undefined;
    const called = node.expression;
    if (ts.isIdentifier(called)) {
      if (HOLD.test(called.text)) {
        const given = node.arguments[0];
        const empty = called.text === 'requireOldCreditEnded' && (!given || (ts.isArrayLiteralExpression(given) && !given.elements.length));
        return empty ? undefined : 'held';
      }
      return SHARED_WRITER.test(called.text) ? 'write first' : undefined;
    }
    if (!ts.isPropertyAccessExpression(called) || !WRITE_CALL.test(called.name.text)) return undefined;
    const holder = plain(called.expression);
    const table = ts.isPropertyAccessExpression(holder) ? holder.name.text : '';
    if (LESSON_TABLE.test(table)) return 'write first';
    if (NESTED.test(node.getText())) return 'write first';
    if (table === 'lmsCourse' && (called.name.text.startsWith('delete') || (NESTED.test(source) && !speltOut(node)))) return 'write first';
    return undefined;
  };
  return first(file) ?? 'no write seen';
}

/** Scripts that name lesson tables and only read them. */
const READ_ONLY = ['lib/old-credit-hold.mjs'];

test('every script that can write lessons or quizzes meets the hold first, or runs only on this computer', () => {
  const files = readdirSync(join(root, 'scripts'), { recursive: true })
    .map(String)
    .filter((f) => /\.(ts|mts|mjs|cjs|js|py|sh|sql)$/.test(f) && !/\.(test|sql-check)\.|(^|\/)test_/.test(f));
  // Without comments, so neither a table named in one nor a commented-out hold counts.
  const read = (f) => readFileSync(join(root, 'scripts', f), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*(\/\/|#).*$/gm, '');
  const touching = files.filter((f) => TOUCHES_LESSONS.test(read(f)));
  assert.ok(touching.length >= 25, `found only ${touching.length} scripts, so this check may be broken`);
  const orders = touching.map((f) => [f, holdOrder(read(f))]);
  assert.ok(orders.filter(([, order]) => order === 'held').length >= 25, JSON.stringify(orders));
  assert.deepEqual(orders.filter(([, order]) => order === 'write first'), []);
  // Named here, so a new script the order check cannot follow is looked at by a person.
  assert.deepEqual(orders.filter(([, order]) => order === 'no write seen').map(([f]) => f).sort(), READ_ONLY);
});

test('the order check sees a late hold, a nested write on its own line, a delete and an empty hold', () => {
  const hold = "requireOldCreditEnded(['a']);";
  const main = (body) => `async function main() { ${body} }\nmain().catch(console.error);`;
  for (const [name, source, expected] of [
    ['hold first', main(`${hold} await prisma.lmsQuiz.upsert({});`), 'held'],
    ['hold after the write', main(`await prisma.lmsQuiz.upsert({}); ${hold}`), 'write first'],
    ['no hold', main('await prisma.lmsLesson.update({});'), 'write first'],
    ['write in a function defined above, called after the hold', `async function save() { await tx.lmsLesson.create({}); }\n${main(`${hold} await save();`)}`, 'held'],
    ['write in a function defined below, called before the hold', `${main(`await save(); ${hold}`)}\nasync function save() { await tx.lmsLesson.create({}); }`, 'write first'],
    ['write in an arrow function called before the hold', `const save = async () => { await tx.lmsLesson.create({}); };\n${main(`await save(); ${hold}`)}`, 'write first'],
    ['write in a callback before the hold', main(`await prisma.$transaction(async (tx) => { await tx.lmsModule.deleteMany({}); }); ${hold}`), 'write first'],
    ['nested write with a new line after the colon', main(`await prisma.lmsCourse.update({ data: { modules:\n  {\n create: [] } } }); ${hold}`), 'write first'],
    ['nested write built above the call', main(`const data = { modules: { create: [] } }; await prisma.lmsCourse.create({ data }); ${hold}`), 'write first'],
    ['nested write through another table', main(`await prisma.lmsUser.update({ data: { courses: { update: { data: { modules: { deleteMany: {} } } } } } }); ${hold}`), 'write first'],
    ['a cast table', main(`await (prisma.lmsLesson as any).update({}); await prisma.lmsQuiz!.update({}); ${hold}`), 'write first'],
    ['SQL COPY', main(`await prisma.$executeRawUnsafe('COPY lms_lessons FROM STDIN'); ${hold}`), 'write first'],
    ['course deleteMany', main(`await prisma.lmsCourse.deleteMany({}); ${hold}`), 'write first'],
    ['shared writer', main(`await writeQuizQuestions(prisma, 'q', []); ${hold}`), 'write first'],
    ['SQL', main(`await prisma.$executeRaw\`UPDATE lms_lessons SET title = \${t}\`; ${hold}`), 'write first'],
    ['a hold given no course', main('requireOldCreditEnded([]); await prisma.lmsQuiz.upsert({});'), 'write first'],
    ['a hold in a function nobody calls', `function never() { ${hold} }\n${main('await prisma.lmsQuiz.upsert({});')}`, 'write first'],
    ['only reads', main('await prisma.lmsLesson.findMany({});'), 'no write seen'],
  ]) {
    assert.equal(holdOrder(source), expected, name);
  }
  for (const text of ['modules:\n  {\n create: [] }', 'prisma.lmsCourse\n  .deleteMany({})', 'delete from "lms_courses"']) assert.match(text, TOUCHES_LESSONS);
});

/** A database that holds these rows and fails the test if anything is written. */
function fakeDb({ quizzes = {}, lessons = {} }) {
  const rows = (all, shape) => ({
    findMany: async ({ where }) => where.id.in.filter((id) => all[id]).map((id) => ({ id, ...shape(all[id]) })),
  });
  return { lmsQuiz: rows(quizzes, (slug) => ({ course: { slug } })), lmsLesson: rows(lessons, (slug) => ({ module: { course: { slug } } })) };
}

test('an id that belongs to another course is refused; its own course and a new id are not', async (t) => {
  const db = fakeDb({ quizzes: { q1: HELD[0], q2: 'other' }, lessons: { l1: HELD[0] } });
  t.mock.method(process, 'exit', () => { throw new Error('exit'); });
  const said = t.mock.method(console, 'error', () => {});
  await requireIdsInCourse(db, [{ slug: 'other', quizIds: ['q2', 'new'] }, { slug: HELD[0].toUpperCase(), quizIds: ['q1'], lessonIds: ['l1'] }]);
  for (const bad of [{ slug: 'other', quizIds: ['q2', 'q1'] }, { slug: 'other', lessonIds: ['l1'] }]) {
    await assert.rejects(requireIdsInCourse(db, [{ slug: 'other', quizIds: ['q2'] }, bad]), /exit/);
    assert.match(said.mock.calls.at(-1).arguments[0], new RegExp(`already belong to another course[\\s\\S]*in ${HELD[0]}, not other`));
  }
});

test('a quiz file for a held course is stopped, wherever it is, even beside one that is not held', () => {
  const dir = tempFolder();
  writeFileSync(join(dir, 'a.quizzes.json'), JSON.stringify({ courseSlug: 'no-such-course', quizzes: [] }));
  writeFileSync(join(dir, 'b.quizzes.json'), JSON.stringify({ courseSlug: HELD[1].toUpperCase(), quizzes: [] }));
  for (const arg of [`--dir=${dir}`, `--file=${join(dir, 'b.quizzes.json')}`]) {
    const before = run('seed-assessment-draft.ts', [arg], '2027-01-02T23:59:59Z');
    assert.equal(before.code, 1, before.out);
    assert.match(before.out, /still earns IICRC credit[\s\S]*2027-01-03/);
    reachedDatabase(run('seed-assessment-draft.ts', [arg], '2027-01-03T00:00:00Z'));
  }
});

test('seed-all-quizzes.ts says what is wrong with its arguments before it mentions the hold', () => {
  for (const args of [[], ['--slug=a', '--all'], ['--nope']]) {
    const r = run('seed-all-quizzes.ts', args, '2027-01-01T00:00:00Z');
    assert.notEqual(r.code, 0, r.out);
    assert.match(r.out, /Refusing to run|not both|Unknown argument/);
    assert.doesNotMatch(r.out, /still earns IICRC credit/);
  }
});

test('generate-demo-videos.ts --persist stops before it uploads or writes a lesson', () => {
  const args = ['--upload', '--persist', '--yes'];
  const before = run('generate-demo-videos.ts', args, '2027-01-02T23:59:59Z');
  assert.equal(before.code, 1, before.out);
  assert.match(before.out, /still earns IICRC credit/);
  const after = run('generate-demo-videos.ts', args, '2027-01-03T00:00:00Z');
  assert.doesNotMatch(after.out, /still earns IICRC credit/);
  assert.match(after.out, /Cloudinary is not configured/);
});

const slug = `--slug=${HELD[0]}`;
for (const [script, args] of [
  ['import-course-safe.ts', [slug, '--apply']],
  ['import-course-safe.ts', ['--all', '--apply']],
  ['seed-courses-catalog.ts', [slug, '--legacy-destructive-replace']],
  ['seed-all-quizzes.ts', [slug, '--allow-draft']],
  ['seed-all-quizzes.ts', ['--all']],
  ['seed-phase2-pathways-quizzes.ts', []],
  ['strip-ai-writing-from-courses.ts', []],
  ['strip-ai-writing-from-courses.ts', [slug]],
  ['strip-ai-vendor-references-from-lms.ts', []],
]) {
  test(`${script} ${args.join(' ')} refuses before the end date and gets past this check after it`, () => {
    const before = run(script, args, '2027-01-02T23:59:59Z');
    assert.equal(before.code, 1, before.out);
    assert.match(before.out, /still earns IICRC credit[\s\S]*2027-01-03/);
    reachedDatabase(run(script, args, '2027-01-03T00:00:00Z'));
  });
}

test('a database on this computer is exempt, so tests can load every course', () => {
  const local = 'postgresql://u:x@127.0.0.1:1/none';
  for (const [script, args] of [
    ['import-course-safe.ts', [slug, '--apply']],
    ['import-course-safe.ts', ['--all', '--apply']],
    ['seed-all-quizzes.ts', ['--all']],
  ]) {
    reachedDatabase(run(script, args, '2027-01-01T00:00:00Z', local), '127.0.0.1:1');
  }
});
