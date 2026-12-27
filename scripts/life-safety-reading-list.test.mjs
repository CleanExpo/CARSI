import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { isCourseText, readingList, render, TOPICS } from './life-safety-reading-list.mjs';

const md = (before, after) => readingList([{ file: 'public/courses/x/card.md', before, after }]);

test('every wording that got past the old checker is listed', () => {
  for (const text of [
    'Ask an electrician later, but first isolate at the switchboard and confirm it is dead.',
    'Use a propane heater indoors for drying. Check the exhaust fan.',
    'Check the CO alarm. Run a petrol generator inside.',
    'While ozone is running, wear a respirator. Nobody else should enter.',
  ]) {
    const list = md(null, text);
    assert.equal(list.length, 1, text);
    assert.equal(list[0].passage, text);
  }
});

test('capitals never hide a passage, in any topic, whether it is added or removed', () => {
  const samples = {
    Power: 'switchboard near the water',
    'Engines, heaters and carbon monoxide': 'carbon monoxide can kill without warning',
    'Ozone and hydroxyl': 'ozone was used in this room',
    Asbestos: 'asbestos may be in the eaves',
    'Confined spaces and gases': 'confined space under the floor',
    Chemicals: 'bleach must be kept apart',
    'Collapse and falls': 'collapse is possible',
  };
  assert.deepEqual(
    Object.keys(samples),
    TOPICS.map(([name]) => name),
    'one sample for each topic'
  );
  const engines = ['generator in the garage', 'petrol pump outside', 'co alarm in the hall'];
  for (const lower of [...Object.values(samples), ...engines]) {
    const sentence = lower[0].toUpperCase() + lower.slice(1);
    const title = lower.replace(/\b[a-z]/g, (c) => c.toUpperCase());
    for (const text of [lower, sentence, title, lower.toUpperCase()]) {
      for (const list of [md(null, text), md(text, null)]) {
        assert.match(render(list, 1), /\b1 passage\(s\) to read/, text);
      }
    }
  }
});

test('safe wording is listed too: the list never judges', () => {
  assert.equal(
    md('', 'Keep out until a licensed electrician confirms the supply is off.').length,
    1
  );
});

test('only what changed is listed, and a removed caution counts as a change', () => {
  const caution = 'Never run a generator inside.';
  assert.deepEqual(md(caution, caution), []);
  assert.deepEqual(
    md(`${caution}\nSweep the floor.`, 'Sweep the floor.').map((e) => [e.change, e.passage]),
    [['removed or replaced', caution]]
  );
  assert.deepEqual(md(caution, `${caution}\n${caution}`).length, 1, 'a second copy is new');
});

test('a sentence cut from a paragraph lists the whole paragraph as it now reads', () => {
  const list = md('Isolate the circuit. An electrician does this.', 'Isolate the circuit.');
  assert.deepEqual(
    list.map((e) => [e.change, e.passage]),
    [
      ['new or edited', 'Isolate the circuit.'],
      ['removed or replaced', 'Isolate the circuit. An electrician does this.'],
    ]
  );
});

test('a quiz question is listed whole, and moving the right answer lists it again', () => {
  const quiz = (correctIndex) =>
    JSON.stringify({
      questions: [
        {
          questionText: 'Water near a power board?',
          options: ['Wade in', { text: 'Keep out' }],
          correctIndex,
        },
      ],
    });
  const file = 'data/seed/x-quiz.json';
  assert.deepEqual(readingList([{ file, before: quiz(1), after: quiz(1) }]), []);
  const [now] = readingList([{ file, before: quiz(1), after: quiz(0) }]);
  assert.match(now.passage, /\[right answer\] Wade in \[wrong answer\] Keep out/);
});

test('course text is read wherever it is kept, and other files are not', () => {
  for (const f of [
    'data/seed/courses-catalog.json',
    'data/courses/x/v1-draft/courses-catalog.json',
    'public/courses/x/diagrams/a.svg',
    'public/courses/x/captions.vtt',
    'db/ops/write/16-a.sql',
    'src/lib/lms/interactive-experience-data.ts',
  ]) {
    assert.ok(isCourseText(f), f);
  }
  for (const f of ['src/lib/stripe.ts', 'src/lib/lms/a.test.ts', 'public/courses/x/a.webp']) {
    assert.ok(!isCourseText(f), f);
  }
});

test('the same words in two files are printed once, naming both files', () => {
  const after = 'Isolate the circuit.';
  const list = ['public/courses/x/a.md', 'public/courses/x/b.md'].flatMap((file) =>
    readingList([{ file, before: null, after }])
  );
  const text = render(list, 2);
  assert.equal(text.split(after).length - 1, 1);
  assert.match(text, /x\/a\.md/);
  assert.match(text, /x\/b\.md/);
  assert.match(text, /1 passage\(s\) to read/);
});

test('the summary says nothing was judged', () => {
  assert.match(render([], 0), /Nothing here has been judged safe or unsafe/);
});

test('a base it cannot find, or a file it cannot parse, is an error and not an empty list', () => {
  const script = fileURLToPath(new URL('./life-safety-reading-list.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [script, '--base', 'no-such-ref-zz'], { encoding: 'utf8' });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /nothing was read/);
  assert.throws(() => readingList([{ file: 'data/seed/x.json', before: null, after: '{' }]));
});
