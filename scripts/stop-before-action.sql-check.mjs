/**
 * Every safety stop in the correction files must come BEFORE the action it guards.
 *
 *   node scripts/stop-before-action.sql-check.mjs
 *
 * Reads the new wording in db/ops/write 23, 27, 29, 31 and 33, the undo files, the quiz seeds and both
 * Fundamentals catalogue copies. It is a wording check, so it cannot prove that advice is right.
 */
import { readFileSync, readdirSync } from 'node:fs';

let failed = 0;
const expect = (label, got, want = true) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}${ok ? '' : `: ${JSON.stringify(got)}`}`);
};
const dir = 'db/ops/write';
const read = (n) =>
  readFileSync(`${dir}/${readdirSync(dir).find((f) => f.startsWith(`${n}-`))}`, 'utf8');

// Each row is ('REF', 'course', ... $t$old$t$ ... $t$new$t$ ...). The new wording is the second half of its texts.
const rowsOf = (n) =>
  read(n)
    .split(/\n\s*\((?=')/)
    .slice(1)
    .map((chunk) => {
      const texts = [...chunk.split(/\n\s*\) AS v\(/)[0].matchAll(/\$t\$([\s\S]*?)\$t\$/g)].map(
        (m) => m[1]
      );
      // File 31 gives the unchanged question once, before the old and new answers.
      if (texts.length % 2) texts.shift();
      return {
        ref: chunk.match(/^'([^']+)'/)[1],
        from: texts.slice(0, texts.length / 2),
        to: texts.slice(texts.length / 2),
      };
    });

const CHECKS = 'asbestos, cable, pipe and power checks';
// Things that disturb a building material, or put pins into it.
const ACTIONS = [
  /\blift(?:s|ing)?\b[^.]{0,30}\b(?:carpet|corner|panels?|tiles?)\b/i,
  /\bpull(?:s|ing)?\b[^.]{0,20}\bcarpet\b/i,
  /\bpin(?:-type)?(?: moisture)? meter\b/i,
  /\bborescope\b/i,
  /\btest hole\b/i,
  /\btake a sample\b/i,
  /\btake the plasterboard off\b/i,
  /\bdemolition starts\b/i,
  /\bopen(?:s|ing)?\b (?:up )?(?:a|the) (?:wall|wall cavity|ceiling|floor)\b/i,
  /\b(?:cut|drill)(?:s|ting|ling)?\b[^.]{0,30}\b(?:holes?|points|wall)\b/i,
  /\bcheck\b[^.]{0,10}\b(?:underlay|above the ceiling tiles)\b/i,
];
// A stop is the shared phrase, or a passage that asks about asbestos first and covers all four checks itself.
const inFull = (text) => ['asbestos', 'cables and pipes', 'power'].every((w) => text.includes(w));
// A passage that explains the checks counts only from where the last of them has been named.
const stopAt = (text) => {
  const low = text.toLowerCase();
  const at = [CHECKS, 'after safety checks'].map((s) => low.indexOf(s)).filter((i) => i >= 0);
  if (inFull(low))
    at.push(Math.max(...['asbestos', 'cables and pipes', 'power'].map((w) => low.indexOf(w))));
  return Math.min(Infinity, ...at);
};
// Passages where the words above are not an instruction to do the work. Each needs a reason.
const ALLOWED = {
  'S5-4q': 'S8-23 in file 33 replaces it with the full list of checks',
  'S8-9': 'lists the asbestos, cable and pipe checks itself, after the power stop',
  'S8-135': 'follows the full explanation in S8-134',
  'S8-139': 'bare joists and bearers, after entry has been cleared',
};
// Passages that list only some of the checks, because the rest are covered another way.
const SPLIT = {
  'S8-9': 'the power stop is the first sentence of the same passage',
  'S5-4q': 'S8-23 in file 33 replaces it with the full list',
};
const lateStop = (text) => {
  // "Before anyone lifts the carpet, find out whether ..." names the action to say it must wait.
  const steps = text.replace(/\bBefore [^,.]*(?:, [^,.]*){0,3}, (?=find out whether)/g, (m) =>
    ' '.repeat(m.length)
  );
  const act = Math.min(...ACTIONS.map((a) => steps.search(a)).map((i) => (i < 0 ? Infinity : i)));
  if (act === Infinity) return false;
  const stop = stopAt(text);
  // "lift it once the checks are clear" is safe too: the stop is in the same sentence as the action.
  const end = text.indexOf('.', act) < 0 ? text.length : text.indexOf('.', act);
  return stop > end;
};
// A list of checks that leaves one out, such as "the power and asbestos checks".
const partList = (text) =>
  [
    ...text.matchAll(
      /\b(?:asbestos|cable|pipe|power)\b(?:,? (?:and )?(?:asbestos|cable|pipe|power|entry)\b)* checks?\b(?! must cover)/gi
    ),
  ].some((m) => m[0].toLowerCase() !== CHECKS);

expect(
  'the check sees an action before its stop',
  lateStop(`Lift the carpet. Then the ${CHECKS} are clear.`)
);
expect(
  'the check sees an action with no stop',
  lateStop('Once the power is off, lift the carpet at the corner.')
);
expect(
  'the check passes a stop before the action',
  lateStop(`Once the ${CHECKS} are clear, lift the carpet.`),
  false
);
expect(
  'the check sees an asbestos stop with no cable or power stop',
  lateStop('Once asbestos is ruled out, lift the carpet.')
);
expect(
  'the check sees a power stop that comes last',
  lateStop(
    'Drill a test hole once asbestos is ruled out and cables and pipes are found. If it is wet, the power must be off.'
  )
);
expect('the check sees one check on its own', partList('Once the asbestos check is clear, go.'));
expect(
  'the check sees a list with a check missing',
  partList('Once the power and asbestos checks are clear, go.')
);

const files = { 23: 24, 27: 28, 29: 30, 31: 32, 33: 34 };
const used = new Set();
for (const [go, undo] of Object.entries(files)) {
  const rows = rowsOf(go);
  const back = rowsOf(undo);
  expect(`${go}: rows were read`, rows.length > 1 && rows.every((r) => r.to.length > 0));
  expect(
    `${undo} starts from exactly the wording that ${go} leaves`,
    rows
      .filter(
        (r) => JSON.stringify(back.find((b) => b.ref === r.ref)?.from) !== JSON.stringify(r.to)
      )
      .map((r) => r.ref),
    []
  );
  // The switchboard passages have their own, stricter order below.
  const late = rows.filter((r) => go !== '29' && lateStop(r.to.join(' '))).map((r) => r.ref);
  late.filter((ref) => ALLOWED[ref]).forEach((ref) => used.add(ref));
  expect(
    `${go}: every stop comes before its action`,
    late.filter((ref) => !ALLOWED[ref]),
    []
  );
  expect(
    `${go}: every list of checks is the full one`,
    rows.filter((r) => partList(r.to.join(' ')) && !SPLIT[r.ref]).map((r) => r.ref),
    []
  );
}

// Switchboard passages: every stop, in this order, before the first thing a person may do.
const LIGHTNING = 'If you can hear thunder or see lightning, or a storm is close, stay away';
const WATER =
  'If water has reached the switchboard, or may have at any time, stay away from it even if it looks dry now';
const WET_AREA = 'Where water may have reached any power, nobody goes into the wet area';
const PANEL = /Never take off the safety panel|Leave the safety panel on/;
const GO = 'Go to the switchboard only if';
const FIRST = /You can use the switches on the front|You can open the hinged door/;
const ordered = (text) => {
  const at = [LIGHTNING, WATER, WET_AREA, PANEL, GO, FIRST].map((s) =>
    typeof s === 'string' ? text.indexOf(s) : text.search(s)
  );
  return at.every((i, k) => i >= 0 && (k === 0 || i > at[k - 1]));
};
const permit = rowsOf(31)
  .find((r) => r.ref === 'S7-1')
  .to.join(' ');
expect(
  'S7-1: a licensed electrician confirms the power is off before anyone goes in',
  permit.includes('after a licensed electrician has confirmed in writing that the power is off')
);
const boards = rowsOf(29).filter((r) => r.ref !== 'SB5' && r.ref.startsWith('SB'));
expect(
  'four switchboard passages were read',
  boards.map((r) => r.ref),
  ['SB1', 'SB2', 'SB3', 'SB4']
);
for (const r of boards) expect(`${r.ref}: the stops come first, in order`, ordered(r.to[0]));
expect('a moved stop is caught', ordered(boards[0].to[0].replace(WATER, '') + WATER), false);
const before = (text, stop, action) =>
  text.indexOf(stop) >= 0 && text.indexOf(stop) < text.indexOf(action);
for (const r of boards.filter((b) => b.ref !== 'SB2')) {
  expect(
    `${r.ref}: medical equipment is ruled out first`,
    before(r.to[0], 'medical equipment', 'switch off the circuits')
  );
  expect(
    `${r.ref}: the reset stops come first`,
    before(r.to[0], 'Never reset a tripped', 'You can use the switches')
  );
}
for (const r of boards) {
  const answers =
    r.ref === 'SB2'
      ? ['If not, leave it alone', 'If any of these is not true, touch nothing']
      : ['If any of these is not true, do not use the switches'];
  expect(
    `${r.ref}: says what to do when a condition fails`,
    answers.every((a) => r.to[0].includes(a))
  );
}
const trip = boards[1].to[0];
expect(
  'SB2: medical equipment is ruled out first',
  before(trip, 'medical equipment', 'you can switch it off')
);
for (const stop of [
  'do not touch the machines',
  'has tripped, do not reset it',
  'if water may be the cause',
  'storm or flood',
  'never reset it yourself',
])
  expect(
    `SB2: "${stop}" comes before unplugging and resetting`,
    before(trip, stop, 'Unplug your machines, then reset')
  );

for (const file of [
  'data/seed/courses-catalog.json',
  'data/courses/water-damage-restoration-fundamentals/v1-draft/courses-catalog.json',
]) {
  const raw = JSON.stringify(JSON.parse(readFileSync(file, 'utf8')));
  expect(
    `${file} holds the same switchboard passage`,
    raw.split(JSON.stringify(boards[0].to[0]).slice(1, -1)).length,
    2
  );
}
// The quiz seeds that these files change.
const quizzes = readdirSync('data/seed').filter((f) => f.endsWith('-quiz.json'));
const lateQuiz = quizzes.flatMap((f) =>
  (JSON.parse(readFileSync(`data/seed/${f}`, 'utf8')).quizzes ?? [])
    .flatMap((z) => z.questions)
    .filter(
      (q) =>
        (/checks? (?:is|are|must be) clear/.test(`${q.questionText} ${q.explanation ?? ''}`) &&
          partList(`${q.questionText} ${q.explanation ?? ''}`)) ||
        (q.explanation?.includes('checks') && lateStop(q.explanation))
    )
    .map((q) => `${f}: ${q.questionText}`)
);
expect('no quiz seed leaves a check out, or puts the checks after the action', lateQuiz, []);
expect(
  'no exception is out of date',
  Object.keys(ALLOWED).filter((ref) => !used.has(ref)),
  []
);

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
