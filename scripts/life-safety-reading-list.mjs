#!/usr/bin/env node
/**
 * Life-safety reading list: `npm run read:life-safety -- --base origin/main`.
 *
 * Prints every course passage this change adds, edits or removes that touches a topic that can kill
 * (power, engines and heaters, carbon monoxide, ozone, asbestos, confined spaces, mixed chemicals),
 * so that a person reads those passages in full before the change is approved.
 *
 * It does not decide whether a passage is safe, and it never passes or fails one. An earlier version
 * tried to, from word patterns, and two reviews of PR 1607 showed it excusing dangerous instructions
 * because of a nearby word such as "electrician" or "alarm". A listed passage is unread, not wrong.
 *
 * It cannot see words inside pictures, PDFs and video, text edited straight in the live database, or
 * a danger outside TOPICS. An empty list is not a safety review.
 *
 * Exit 0: the list was made. Exit 2: it could not be made, so nothing was checked.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

import { isEntryPoint } from './lib/is-entry-point.mjs';

/**
 * Broad on purpose: a passage listed for no reason costs a glance, a missed one can cost a life.
 * Every pattern ignores capitals, so "co-worker" is listed along with "CO alarm".
 */
export const TOPICS = [
  [
    'Power',
    /switch\s?board|fuse ?box|meter box|isolat\w+|\bcircuits?\b|\bRCDs?\b|\bmains\b|electrician|electrocut|energi[sz]ed|\blive (wire|part|fitting|circuit)|\bGPOs?\b|power (is )?(off|on|board|point)/i,
  ],
  [
    'Engines, heaters and carbon monoxide',
    /carbon monoxide|\bCO\b(?!2)|generator|\b(petrol|diesel|propane|LPG|butane)\b|gas heat|direct[- ]fired|indirect[- ]fired|exhaust|truck-?mount/i,
  ],
  ['Ozone and hydroxyl', /\bozone\b|hydroxyl/i],
  ['Asbestos', /asbestos/i],
  [
    'Confined spaces and gases',
    /confined space|hydrogen sulphide|\bH2S\b|sewer gas|oxygen (level|deplet|deficien)|methane/i,
  ],
  [
    'Chemicals',
    /bleach|chlorine|hypochlorite|ammonia|flammable|do not mix|never mix|\bmix(ing|ed)? (with|products|chemicals)/i,
  ],
  ['Collapse and falls', /collaps\w+|sagging|working at height|\bladders?\b/i],
];

const READ =
  /^(data\/(seed|courses)\/.*\.(json|md|svg|vtt|html)|public\/courses\/.*\.(md|svg|vtt|html)|db\/ops\/write\/.*\.sql|src\/lib\/lms\/.*\.tsx?)$/;
export const isCourseText = (file) => READ.test(file) && !/\.test\.tsx?$/.test(file);

const plain = (s) =>
  s
    .replace(/data:image[^"')\s]+/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&[mn]dash;/g, '—')
    .replace(/&[lr]squo;|&#x27;|&#39;/g, "'")
    .replace(/&[lr]dquo;|&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const paragraphs = (s) =>
  s
    .split(/<\/(?:p|li|tr|h\d|text|desc|title)>|\r?\n/i)
    .map(plain)
    .filter(Boolean);

function fromJson(node) {
  if (typeof node === 'string') return paragraphs(node);
  if (Array.isArray(node)) return node.flatMap(fromJson);
  if (!node || typeof node !== 'object') return [];
  if (typeof node.questionText === 'string' && Array.isArray(node.options)) {
    // A question is read whole, with the right answer marked: a wrong answer is meant to be wrong.
    const text = (o) => (typeof o === 'string' ? o : (o?.text ?? ''));
    const options = node.options
      .map((o, i) => `${i === node.correctIndex ? '[right answer]' : '[wrong answer]'} ${text(o)}`)
      .join(' ');
    const question = plain(
      `${node.questionText} ${options} [explanation] ${node.explanation ?? ''}`
    );
    return [question, ...paragraphs(node.sourceQuote ?? '')];
  }
  return Object.values(node).flatMap(fromJson);
}

export function passagesOf(file, text) {
  if (file.endsWith('.json')) return fromJson(JSON.parse(text));
  if (/\.tsx?$/.test(file)) {
    return [...text.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)]
      .map((m) => plain(m[1] ?? m[2] ?? m[3] ?? ''))
      .filter((t) => t.includes(' '));
  }
  return paragraphs(text);
}

const topicsOf = (passage) => TOPICS.filter(([, re]) => re.test(passage)).map(([name]) => name);

/** Items of `a` left over once each item of `b` has cancelled one copy. */
function minus(a, b) {
  const left = new Map();
  for (const x of b) left.set(x, (left.get(x) ?? 0) + 1);
  return a.filter((x) => {
    const n = left.get(x) ?? 0;
    if (n > 0) left.set(x, n - 1);
    return n === 0;
  });
}

/** `before` or `after` is null when the file does not exist on that side. */
export function readingList(files) {
  const list = [];
  for (const { file, before, after } of files) {
    const was = before === null ? [] : passagesOf(file, before);
    const now = after === null ? [] : passagesOf(file, after);
    const add = (change, passages) => {
      for (const passage of passages) {
        const topics = topicsOf(passage);
        if (topics.length > 0) list.push({ file, change, topics, passage });
      }
    };
    add('new or edited', minus(now, was));
    add('removed or replaced', minus(was, now));
  }
  return list;
}

/** The same words often sit in several files: print them once and name every place. */
export function render(list, fileCount) {
  const groups = new Map();
  for (const e of list) {
    const key = JSON.stringify([e.change, e.passage]);
    const g = groups.get(key) ?? { ...e, files: new Set() };
    g.files.add(e.file);
    groups.set(key, g);
  }
  return [
    '## Life-safety reading list',
    '',
    `${fileCount} changed course file(s) read. ${groups.size} passage(s) to read in full before approving.`,
    '',
    'Ask of each one: if someone followed this exactly, could it kill them? Nothing here has been judged safe or unsafe.',
    '',
    ...[...groups.values()].flatMap((g) => [
      `- **${g.change}** (${g.topics.join('; ')}): ${g.passage}`,
      ...[...g.files].map((f) => `  - \`${f}\``),
    ]),
    '',
  ].join('\n');
}

function main() {
  const at = process.argv.indexOf('--base');
  const base = at > 0 ? process.argv[at + 1] : 'origin/main';
  const git = (...args) =>
    execFileSync('git', args, {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  const from = git('merge-base', base, 'HEAD').trim();
  const status = git('diff', '--name-status', '--no-renames', '-z', from, 'HEAD').split('\0');
  const files = [];
  for (let i = 0; i + 1 < status.length; i += 2) {
    const [kind, file] = [status[i], status[i + 1]];
    if (!isCourseText(file)) continue;
    files.push({
      file,
      before: kind === 'A' ? null : git('show', `${from}:${file}`),
      after: kind === 'D' ? null : git('show', `HEAD:${file}`),
    });
  }
  const text = render(readingList(files), files.length);
  console.log(text);
  // GitHub refuses a step summary over 1 MiB; the full list is always in the log.
  if (process.env.GITHUB_STEP_SUMMARY) {
    const short =
      text.length > 900_000
        ? `${text.slice(0, 900_000)}\n\nCut short. The full list is in the job log.\n`
        : text;
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, short);
  }
}

if (isEntryPoint(import.meta.url)) {
  try {
    main();
  } catch (e) {
    console.error(
      `✖ Life-safety reading list could not be made, so nothing was read: ${e.message}`
    );
    process.exit(2);
  }
}
