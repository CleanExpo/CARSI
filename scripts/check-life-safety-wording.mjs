#!/usr/bin/env node
/**
 * Life-safety wording guard: `npm run check:life-safety`.
 *
 * Reads every course in this repository together, drafts included (lessons, quizzes, field cards, diagrams and the
 * practice activities) for instructions that could kill someone who followed them exactly. It exists
 * because a published course told technicians to isolate a circuit and confirm it dead themselves,
 * while CARSI's own safety course says a licensed electrician must. Each course had passed its own
 * review: nothing compared them.
 *
 * It fails on a new fault. Faults already known when it was written are listed in
 * `life-safety-known.json`: never add to that list to get a build through, fix the wording.
 *
 * What it cannot see: lesson text that exists only in the live database, words inside pictures and
 * video, and any danger without a rule below. A pass is not a safety review.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { isEntryPoint } from './lib/is-entry-point.mjs';

const sentences = (t) => t.split(/(?<=[.!?;])\s+/);

/**
 * True when one sentence gives the instruction and that same sentence does not make it safe. A
 * caution elsewhere in the paragraph never excuses it: that is how the first version of this check
 * passed "isolate at the switchboard and confirm it is dead" beside a later line about electricians.
 */
const unsafeSentence = (t, danger, safe) => sentences(t).some((s) => danger(s) && !safe.test(s));

export const RULES = [
  {
    id: 'power-isolation',
    why: 'A licensed electrician confirms the supply is off. Keep people out until then, and away from a switchboard water may have reached.',
    fault: (t) =>
      unsafeSentence(
        t,
        (s) =>
          /\bisolat\w*\b[^.]{0,60}\bat the (switch)?board\b/i.test(s) ||
          /\bconfirm\w*\b[^.]{0,40}\bdead\b/i.test(s) ||
          /\bpower safe by isolating\b/i.test(s),
        /electrician/i
      ),
  },
  {
    id: 'switchboard-water',
    why: 'Stay away if there is any chance water has reached the switchboard. Damage does not have to show.',
    fault: (t) =>
      /\b(switch)?board\b/i.test(t) && /\bno (visible )?(sign of )?water damage\b/i.test(t),
  },
  {
    id: 'switchboard-cover',
    why: 'Only a licensed electrician opens a switchboard. Stay away from one that water may have reached.',
    fault: (t) =>
      unsafeSentence(
        t,
        (s) =>
          /\b(pull|take|remov\w*|open\w*|lift\w*|unscrew\w*)\b[^.]{0,40}\b(switchboard|fuse box|meter box)\b|\bcover off\b[^.]{0,20}\bboard\b/i.test(
            s
          ),
        /electrician|\bnever\b|do not|don't/i
      ),
  },
  {
    id: 'ozone-respirator',
    why: 'Nobody stays in a space while ozone is running, and a respirator does not change that.',
    fault: (t) =>
      /\bozone\b/i.test(t) &&
      unsafeSentence(
        t,
        (s) => /\brespirator\b/i.test(s) && /\b(wear|use|step up|running|during|while)\b/i.test(s),
        /nobody|no one|\bnever\b|\bnot\b/i
      ),
  },
  {
    id: 'carbon-monoxide-limit',
    why: 'From 1 December 2026 the Australian limit is 20 ppm averaged over eight hours, not 30 ppm.',
    fault: (t) => /carbon monoxide|\bCO\b/.test(t) && /\b30\s*ppm\b/i.test(t),
  },
  {
    id: 'fuel-heater-indoors',
    why: 'A gas or propane heater used for drying makes carbon monoxide. Say where it stands, how the exhaust leaves and what to do if an alarm sounds.',
    fault: (t) =>
      /\b(propane|LPG|(?<!unflued )(?<!no )gas)\b[^.]{0,20}\bheat(er|ers|ing)?\b|\bdirect[- ]fired\b/i.test(
        t
      ) &&
      /\bdry(ing|ers?|s)?\b/i.test(t) &&
      !/carbon monoxide|\bCO\b|\bexhaust\b/i.test(t) &&
      unsafeSentence(
        t,
        (s) =>
          /\bheat(er|ers|ing)?\b|\bdirect[- ]fired\b/i.test(s) &&
          /\b(propane|LPG|gas|fired)\b/i.test(s),
        /\boutside\b|\boutdoors\b|\bnever\b|\bno (gas|propane|LPG)\b|\bdangerous\b/i
      ),
  },
  {
    id: 'engine-indoors',
    why: 'A petrol or diesel engine running inside can kill in minutes. The first move is everyone out into fresh air, then call for help.',
    fault: (t) =>
      /\b(petrol|diesel)\b[^.]{0,30}\b(generator|engine)\b/i.test(t) &&
      /\b(inside|indoors|enclosed)\b/i.test(t) &&
      !/carbon monoxide|\bCO\b|everyone out|get out|evacuate|fresh air|\bnever\b[^.]{0,60}\b(inside|indoors|enclosed)\b/i.test(
        t
      ),
  },
  {
    id: 'ozone-limit',
    why: 'The Australian ozone limit is a peak of 0.1 ppm. It is never averaged over the day.',
    fault: (t) =>
      /\bozone\b/i.test(t) &&
      unsafeSentence(
        t,
        (s) => /0\.1\s*ppm/i.test(s) && /\b(eight|8)[- ]hour|\bTWA\b|time-weighted/i.test(s),
        /\bpeak\b|\bceiling\b|\bnot\b|\bnever\b/i
      ),
  },
];

const plain = (s) =>
  s
    .replace(/data:image[^"')\s]+/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&rsquo;|&#x27;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** One passage per paragraph, list item, table row or line. */
const paragraphs = (s) =>
  s
    .split(/<\/(?:p|li|tr|h\d|text|desc)>|\r?\n/i)
    .map(plain)
    .filter(Boolean);

/**
 * Passages in a parsed JSON file. A quiz question is read as what it teaches (question, right answer
 * and explanation): a dangerous WRONG answer is the point of the question.
 */
export function passagesFromJson(node) {
  if (typeof node === 'string') return paragraphs(node);
  if (Array.isArray(node)) return node.flatMap(passagesFromJson);
  if (!node || typeof node !== 'object') return [];
  if (typeof node.questionText === 'string' && Array.isArray(node.options)) {
    const right = node.options[node.correctIndex];
    const answer = typeof right === 'string' ? right : (right?.text ?? '');
    const taught = plain(`${node.questionText} ${answer}. ${node.explanation ?? ''}`);
    // The quote is copied from the lesson, often the only copy here of text held in the database.
    return [taught, ...paragraphs(node.sourceQuote ?? '')];
  }
  return Object.values(node).flatMap(passagesFromJson);
}

/** Text a learner reads in the practice activities: quoted strings in the TypeScript source. */
export function passagesFromSource(source) {
  return [...source.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)]
    .map((m) => plain(m[1] ?? m[2] ?? ''))
    .filter((t) => t.includes(' '));
}

export function findFaults(files) {
  const out = [];
  for (const { file, text } of files) {
    const passages = file.endsWith('.json')
      ? passagesFromJson(JSON.parse(text))
      : file.endsWith('.ts')
        ? passagesFromSource(text)
        : paragraphs(text);
    for (const passage of passages) {
      for (const rule of RULES) {
        if (rule.fault(passage)) out.push({ rule: rule.id, file, passage });
      }
    }
  }
  return out;
}

/** Splits faults into new ones and known ones, and lists known entries that no longer match. */
export function compareWithKnown(faults, known) {
  const matches = (k, f) => k.rule === f.rule && k.file === f.file && f.passage.includes(k.quote);
  return {
    fresh: faults.filter((f) => !known.some((k) => matches(k, f))),
    fixed: known.filter((k) => !faults.some((f) => matches(k, f))),
  };
}

function walk(dir, wanted) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return walk(path, wanted);
    return wanted.test(e.name) ? [path] : [];
  });
}

if (isEntryPoint(import.meta.url)) {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = join(here, '..');
  const paths = [
    ...walk(join(root, 'data', 'seed'), /\.json$/),
    ...walk(join(root, 'data', 'courses'), /\.(json|md|svg|vtt|html)$/),
    ...walk(join(root, 'public', 'courses'), /\.(md|svg|vtt|html)$/),
    join(root, 'src', 'lib', 'lms', 'interactive-experience-data.ts'),
  ];
  const files = paths.map((p) => ({ file: relative(root, p), text: readFileSync(p, 'utf8') }));
  if (!files.some((f) => f.file.endsWith('courses-catalog.json')) || files.length < 50) {
    console.error(`✖ check:life-safety read only ${files.length} files, so it proves nothing.`);
    process.exit(1);
  }
  const known = JSON.parse(readFileSync(join(here, 'life-safety-known.json'), 'utf8')).faults;
  const faults = findFaults(files);
  const { fresh, fixed } = compareWithKnown(faults, known);

  for (const k of fixed) {
    console.log(
      `Fixed since it was listed, remove from life-safety-known.json: ${k.file} (${k.rule})`
    );
  }
  if (fresh.length > 0) {
    console.error(`\n✖ Life-safety wording: ${fresh.length} new fault(s)\n`);
    for (const f of fresh) {
      console.error(`  ${f.file}\n    ${f.passage.slice(0, 260)}`);
      console.error(`    ${f.rule}: ${RULES.find((r) => r.id === f.rule).why}\n`);
    }
    process.exit(1);
  }
  console.log(
    `✓ Life-safety wording: no new faults in ${files.length} files (${known.length - fixed.length} known and still to fix).`
  );
}
