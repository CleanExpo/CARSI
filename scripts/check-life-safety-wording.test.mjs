import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';

import {
  compareWithKnown,
  findFaults,
  passagesFromJson,
  RULES,
} from './check-life-safety-wording.mjs';

const rules = (file, text) => findFaults([{ file, text }]).map((f) => f.rule);
const md = (text) => rules('card.md', text);

test('the wording that was live on 27/12/2026 is caught', () => {
  assert.deepEqual(
    md(
      'You isolate the circuit at the switchboard, confirm it is dead, and only then connect your gear.'
    ),
    ['power-isolation']
  );
  assert.deepEqual(md('Pull the cover off the switchboard early.'), ['switchboard-cover']);
  assert.deepEqual(md('If you are running ozone, step up to a full-face respirator.'), [
    'ozone-respirator',
  ]);
  assert.deepEqual(
    md('The Australian exposure standard for CO is 30 ppm, reducing to 20 ppm in 2026.'),
    ['carbon-monoxide-limit']
  );
  assert.deepEqual(
    md('Use propane or electric heating to keep the drying zone above 15 degrees.'),
    ['fuel-heater-indoors']
  );
  assert.deepEqual(
    md(
      'If a petrol-powered generator is running inside an enclosed space, the first move is to kill the source.'
    ),
    ['engine-indoors']
  );
  assert.deepEqual(
    md('The standard for ozone is 0.1 ppm as an eight-hour time-weighted average.'),
    ['ozone-limit']
  );
});

test('the corrected wording passes', () => {
  for (const text of [
    'Stay away from the switchboard. A licensed electrician opens it.',
    'Nobody stays in the space while ozone is running, and a respirator does not change that.',
    'Keep everyone out until a licensed electrician confirms the supply is off.',
    'The Australian limit for carbon monoxide is 20 ppm averaged over eight hours.',
    'Stand a propane heater outside the drying zone and duct the warm air in.',
    'Never run a petrol generator inside. If one is running, get everyone out first.',
    'The workplace limit for ozone is a peak of 0.1 ppm. It is not an 8-hour average.',
  ]) {
    assert.deepEqual(md(text), [], text);
  }
});

test('a caution in another paragraph does not excuse the instruction', () => {
  const html = '<p>Isolate the power at the switchboard.</p><p>An electrician may visit later.</p>';
  assert.deepEqual(rules('x.json', JSON.stringify({ contentBody: html })), ['power-isolation']);
});

test('a caution later in the same paragraph does not excuse the instruction', () => {
  assert.deepEqual(
    md(
      'Isolate affected circuits at the switchboard and confirm they are dead. Anything that has been under water stays off until a licensed electrician checks it.'
    ),
    ['power-isolation']
  );
  assert.deepEqual(
    md('Pull the cover off the switchboard early. A licensed electrician checks wet appliances.'),
    ['switchboard-cover']
  );
  assert.deepEqual(
    md('While ozone is running, wear a full-face respirator. Nobody else should enter.'),
    ['ozone-respirator']
  );
  assert.deepEqual(
    md(
      'Only touch a switchboard that shows no sign of water damage; otherwise wait for the electrician.'
    ),
    ['switchboard-water']
  );
});

test('a quiz is judged on what it teaches, not on its wrong answers', () => {
  const question = (correctIndex) =>
    JSON.stringify({
      questionText: 'Water is near the power board. What comes first?',
      options: ['Isolate it at the switchboard', 'Keep out until the electrician has been'],
      correctIndex,
      explanation: 'Water and mains power can kill.',
    });
  assert.deepEqual(rules('q.json', question(0)), ['power-isolation']);
  assert.deepEqual(rules('q.json', question(1)), []);
});

test('the lesson sentence quoted beside a question is read too', () => {
  const passages = passagesFromJson({
    questionText: 'Q',
    options: [{ text: 'A' }],
    correctIndex: 0,
    sourceQuote: 'Use propane heating to finish drying.',
  });
  assert.ok(passages.includes('Use propane heating to finish drying.'));
});

test('a known fault is allowed only in its own file, and is reported once fixed', () => {
  const faults = findFaults([{ file: 'a.md', text: 'Isolate power at the board.' }]);
  const known = [{ rule: 'power-isolation', file: 'a.md', quote: 'Isolate power' }];
  assert.equal(compareWithKnown(faults, known).fresh.length, 0);
  assert.equal(compareWithKnown([{ ...faults[0], file: 'b.md' }], known).fresh.length, 1);
  assert.equal(compareWithKnown([], known).fixed.length, 1);
});

test('every rule says what to do, and the repository passes', () => {
  for (const rule of RULES) assert.ok(rule.why.length > 20, rule.id);
  const out = execFileSync('node', ['scripts/check-life-safety-wording.mjs'], { encoding: 'utf8' });
  assert.match(out, /no new faults in \d+ files/);
});
