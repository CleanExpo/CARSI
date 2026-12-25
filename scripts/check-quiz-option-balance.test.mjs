#!/usr/bin/env node
/**
 * Non-vacuity test for check-quiz-option-balance.mjs. Each planted control is a quiz the guard
 * MUST reject; if any passes, the guard cannot fail and its green means nothing.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import {
  answerCycle,
  questionProblems,
  quizProblems,
  wordCount,
} from './check-quiz-option-balance.mjs';

// Planted control 1: the classic giveaway, one long qualified correct answer.
assert.ok(
  questionProblems([
    'Yes',
    'No',
    'Only when the surface is below the dew point of the room air',
    'Never',
  ]).length > 0,
  'unequal word counts must fail'
);
// Planted control 2: equal word counts but one option far longer in characters.
assert.ok(
  questionProblems([
    'Dry air',
    'Wet air',
    'Supersaturated thermodynamically-equilibrated air',
    'Cold air',
  ]).some((p) => p.startsWith('character')),
  'equal words but very unequal characters must fail'
);
// Planted control 3: the answer is always in the same position.
const samePos = {
  questions: Array.from({ length: 5 }, () => ({
    options: ['One a', 'Two b', 'Six c', 'Ten d'],
    correctIndex: 2,
  })),
};
assert.ok(
  quizProblems(samePos).some((p) => p.includes('every correct answer')),
  'constant answer position must fail'
);
// Planted control 4: the answer cycles 0,1,2,3 (the mm-r1 P1 pattern), and a 2-cycle.
const quizAt = (positions) => ({
  questions: positions.map((correctIndex) => ({
    options: ['One a', 'Two b', 'Six c', 'Ten d'],
    correctIndex,
  })),
});
const cycle4 = Array.from({ length: 20 }, (_, i) => i % 4);
assert.ok(
  quizProblems(quizAt(cycle4)).some((p) => p.includes('cycle of 4')),
  '0,1,2,3 answer cycle must fail'
);
assert.ok(
  quizProblems(quizAt([1, 3, 1, 3, 1, 3, 1, 3])).some((p) => p.includes('cycle of 2')),
  '2-cycle must fail'
);
assert.equal(answerCycle(cycle4), 4);
// Positive control: balanced but irregular positions pass.
assert.equal(answerCycle([2, 0, 3, 1, 1, 3, 0, 2, 3, 2, 0, 0, 1, 3, 2, 1, 0, 3, 1, 2]), 0);
assert.deepEqual(
  quizProblems(quizAt([2, 0, 3, 1, 1, 3, 0, 2, 3, 2, 0, 0, 1, 3, 2, 1, 0, 3, 1, 2])),
  []
);

// Formatting must not hide or add words: tags and entities are not words.
assert.equal(wordCount('About 16.7 &deg;C'), 3);
assert.equal(wordCount('<strong>Eight</strong> climate zones'), 3);

// Positive control: a balanced question passes.
assert.deepEqual(
  questionProblems([
    'About 16.7 &deg;C',
    'About 12.0 &deg;C',
    'About 19.0 &deg;C',
    'About 21.3 &deg;C',
  ]),
  []
);

// End to end: the CLI exits 1 for an enforced unbalanced quiz and 0 when it is advisory.
const here = resolve('scripts/check-quiz-option-balance.mjs');
const dir = mkdtempSync(join(tmpdir(), 'quiz-balance-'));
try {
  mkdirSync(join(dir, 'data/seed'), { recursive: true });
  writeFileSync(
    join(dir, 'data/seed/planted-course-quiz.json'),
    JSON.stringify({
      courseSlug: 'planted-course',
      quizzes: [
        {
          title: 'Planted',
          questions: [
            {
              options: ['Yes', 'Absolutely yes in every single case', 'No', 'Maybe'],
              correctIndex: 1,
            },
          ],
        },
      ],
    })
  );
  const run = (args) => {
    try {
      execFileSync(process.execPath, [here, ...args], { cwd: dir, stdio: 'pipe' });
      return 0;
    } catch (e) {
      return e.status;
    }
  };
  assert.equal(run(['--enforce=planted-course']), 1, 'enforced unbalanced quiz must exit 1');
  assert.equal(run([]), 0, 'advisory mode exits 0');
  assert.equal(run(['--enforce=no-such-course']), 2, 'unknown enforced slug must exit 2');

  // Invoked through a symlinked path (e.g. /tmp -> /private/tmp on macOS) the CLI must still run:
  // a cyclic fixture has to exit 1, not 0 with no output.
  writeFileSync(
    join(dir, 'data/seed/cyclic-course-quiz.json'),
    JSON.stringify({
      courseSlug: 'cyclic-course',
      quizzes: [
        {
          title: 'Cyclic',
          questions: Array.from({ length: 8 }, (_, i) => ({
            options: ['One a', 'Two b', 'Six c', 'Ten d'],
            correctIndex: i % 4,
          })),
        },
      ],
    })
  );
  const link = join(dir, 'linked-scripts');
  symlinkSync(dirname(here), link);
  const linkedOut = (() => {
    try {
      return {
        status: 0,
        out: execFileSync(
          process.execPath,
          [join(link, basename(here)), '--enforce=cyclic-course'],
          { cwd: dir, encoding: 'utf8', stdio: 'pipe' }
        ),
      };
    } catch (e) {
      return { status: e.status, out: String(e.stdout) };
    }
  })();
  assert.equal(
    linkedOut.status,
    1,
    'CLI run through a symlinked path must exit 1 on a cyclic quiz'
  );
  assert.match(
    linkedOut.out,
    /cycle of 4/,
    'CLI run through a symlinked path must report the cycle'
  );

  // Fail closed: an unreadable quiz file is an error, not a skipped file.
  writeFileSync(join(dir, 'data/seed/broken-quiz.json'), '{ not json');
  assert.equal(run([]), 2, 'unparseable quiz file must exit 2');
} finally {
  rmSync(dir, { recursive: true, force: true });
}

// Fail closed: a seed directory with no quizzes must not report a pass.
const empty = mkdtempSync(join(tmpdir(), 'quiz-balance-empty-'));
try {
  mkdirSync(join(empty, 'data/seed'), { recursive: true });
  let status = 0;
  try {
    execFileSync(process.execPath, [here], { cwd: empty, stdio: 'pipe' });
  } catch (e) {
    status = e.status;
  }
  assert.notEqual(status, 0, 'zero quizzes scanned must exit non-zero');
} finally {
  rmSync(empty, { recursive: true, force: true });
}
// Planted control: two identical options leave the learner fewer real choices (GP-718).
assert.ok(
  questionProblems(['Dry air', 'Wet air', 'Dry air', 'Hot air']).some((p) =>
    p.startsWith('duplicate')
  ),
  'duplicate options must fail'
);

// GP-718: new courses are built under data/courses/<slug>/v1-draft/ before promotion. A draft
// quiz must be scanned and enforceable, not silently skipped.
const drafts = mkdtempSync(join(tmpdir(), 'quiz-balance-drafts-'));
try {
  mkdirSync(join(drafts, 'data/seed'), { recursive: true });
  const draftDir = join(drafts, 'data/courses/draft-course/v1-draft');
  mkdirSync(draftDir, { recursive: true });
  writeFileSync(
    join(draftDir, 'draft-course-quiz.json'),
    JSON.stringify({
      courseSlug: 'draft-course',
      quizzes: [
        {
          title: 'Draft planted',
          questions: [
            {
              options: ['Yes', 'Absolutely yes in every single case', 'No', 'Maybe'],
              correctIndex: 1,
            },
          ],
        },
      ],
    })
  );
  // A folder that is not a v1-draft must not be scanned.
  mkdirSync(join(drafts, 'data/courses/draft-course/scaffold'), { recursive: true });
  writeFileSync(
    join(drafts, 'data/courses/draft-course/scaffold/scaffold-quiz.json'),
    '{ not json'
  );
  const runDraft = (args) => {
    try {
      return {
        status: 0,
        out: execFileSync(process.execPath, [here, ...args], {
          cwd: drafts,
          encoding: 'utf8',
          stdio: 'pipe',
        }),
      };
    } catch (e) {
      return { status: e.status, out: String(e.stdout) + String(e.stderr) };
    }
  };
  const enforced = runDraft(['--enforce=draft-course']);
  assert.equal(enforced.status, 1, 'an enforced unbalanced draft quiz must exit 1');
  assert.match(
    enforced.out,
    /data\/courses\/draft-course\/v1-draft\/draft-course-quiz\.json/,
    'the report must name the draft file by its path'
  );
  assert.match(enforced.out, /scanned 1 quizzes \(0 seed, 1 draft\)/, 'scanned totals by source');
  assert.equal(runDraft([]).status, 0, 'a draft quiz is advisory unless enforced');
} finally {
  rmSync(drafts, { recursive: true, force: true });
}
// Ruling 5 (VERDICT-1490): Wave 2 quizzes live in data/seed/assessment-drafts/. The guard read
// data/seed non-recursively, so those quizzes were never scanned and its "0 failing" said nothing
// about them. A planted unbalanced quiz there must be scanned, named and enforceable.
const assess = mkdtempSync(join(tmpdir(), 'quiz-balance-assessment-drafts-'));
try {
  mkdirSync(join(assess, 'data/seed/assessment-drafts'), { recursive: true });
  writeFileSync(
    join(assess, 'data/seed/assessment-drafts/assess-course.quizzes.json'),
    JSON.stringify({
      courseSlug: 'assess-course',
      quizzes: [
        {
          title: 'Assessment draft planted',
          questions: [
            {
              options: ['Yes', 'Absolutely yes in every single case', 'No', 'Maybe'],
              correctIndex: 1,
            },
          ],
        },
      ],
    })
  );
  const runAssess = (args) => {
    try {
      return {
        status: 0,
        out: execFileSync(process.execPath, [here, ...args], {
          cwd: assess,
          encoding: 'utf8',
          stdio: 'pipe',
        }),
      };
    } catch (e) {
      return { status: e.status, out: String(e.stdout) + String(e.stderr) };
    }
  };
  const enforcedAssess = runAssess(['--enforce=assess-course']);
  assert.equal(
    enforcedAssess.status,
    1,
    'an enforced unbalanced quiz in data/seed/assessment-drafts must exit 1'
  );
  assert.match(
    enforcedAssess.out,
    /data\/seed\/assessment-drafts\/assess-course\.quizzes\.json/,
    'the report must name the assessment-drafts file by its path'
  );
  assert.match(
    enforcedAssess.out,
    /scanned 1 quizzes \(0 seed, 1 draft\)/,
    'an assessment-drafts quiz counts as a draft'
  );
  assert.equal(runAssess([]).status, 0, 'an assessment-drafts quiz is advisory unless enforced');
  const planted = JSON.parse(
    readFileSync(join(assess, 'data/seed/assessment-drafts/assess-course.quizzes.json'), 'utf8')
  );
  for (let n = 0; n < 900; n += 1) {
    writeFileSync(
      join(assess, `data/seed/assessment-drafts/later-course-${n}.quizzes.json`),
      JSON.stringify({ ...planted, courseSlug: `later-course-${n}` })
    );
  }
  assert.match(
    runAssess(['--enforce=assess-course']).out,
    /FAIL +\S+assess-course\.quizzes\.json[^\n]*\n( +- [^\n]*\n)+scanned 901 quizzes/,
    'the failing quiz is named at the end, however many advisory ones there are'
  );
  assert.equal(JSON.parse(runAssess(['--json']).out).length, 901, 'a long report is not cut off');
} finally {
  rmSync(assess, { recursive: true, force: true });
}
console.log('check-quiz-option-balance: all planted controls rejected, positive control passed');
