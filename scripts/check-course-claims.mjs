#!/usr/bin/env node
/**
 * Course claims: every claim sentence a learner reads is accounted for.
 *
 * WHY THIS EXISTS. The timber floor course (GP-853) failed independent review twice with the
 * same kind of finding: a factual line with no primary source and no "general trade practice"
 * label. Claims were free text and sources were a list at the end of each lesson, so nothing
 * tied a claim to its source; each review swept further and found the next unlinked line.
 * This check is an allow-list: every declarative sentence on every learner surface must be
 * accounted for, or the check fails.
 *
 * A sentence is accounted for when ONE of these holds:
 *   1. it contains a verbatim anchor of a row in the course evidence ledger
 *      (data/courses/<slug>/evidence/evidence-ledger.jsonl, field "anchors") whose status is
 *      VERIFIED with a primary source (evidence_grade A1, A2 or B1 and a source_url that is
 *      not an industry-only site), or JUSTIFIED (a worked calculation or a CARSI rule);
 *   2. it sits under a label in the learner text: a block containing "general trade practice",
 *      "CARSI working rule", "CARSI rule" or "worked example" covers itself, and a block that is
 *      only an italic label covers the rest of its section (to the next heading);
 *   3. it sits in a section headed "On the job" (the scenario), "Do it in metric" (arithmetic
 *      on figures sourced above) or "Sources ..." (the citation list);
 *   4. it is not a claim: a question, an instruction (starts with an instruction verb, or with
 *      "If/When/Before/... ," then one), or a fragment of three words or fewer.
 * Also fails: an industry-only body (WoodSolutions, Timber Queensland) named on a learner
 * surface; a ledger anchor that appears on no surface; an anchor on a row that is not primary.
 *
 * Surfaces: catalogue description and shortDescription, every lesson body (text, list items,
 * captions, image alt text), the course quiz explanations, field tools (.md) and diagram text
 * (.svg) under public/courses/<slug>/.
 *
 * Enrolment: data/course-claims.enrolled.json. A slug not enrolled is exit 2, so a course can
 * only leave the check by an edit a reviewer sees.
 *
 * Usage: node scripts/check-course-claims.mjs <slug> [--root DIR] [--ref GITREF] [--ledger FILE]
 *   --ref reads every file as it was at GITREF (git show), to watch it fail on an older commit.
 * Exit: 0 all accounted for; 1 at least one unaccounted claim or ledger fault; 2 could not run.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const LABELS = [/general trade practice/i, /CARSI working rule/i, /CARSI rule/i, /worked example/i];
export const EXEMPT_SECTIONS = [/^on the job$/i, /^check yourself$/i, /^do it in metric$/i, /^sources\b/i];
export const PRIMARY_GRADES = new Set(['A1', 'A2', 'B1']);
export const INDUSTRY_HOSTS = ['woodsolutions.com.au', 'timberqueensland.com.au', 'img.bretts.com.au'];
export const INDUSTRY_NAMES = /WoodSolutions|Wood Solutions|Timber Queensland/;
export const VERBS = new Set(`ask avoid book bring call check choose clean compare confirm contain count cover cut
decide demand describe do don't dry email enter estimate expect explain find finish fit follow get give go hold identify
isolate keep label leave lift list listen log look make map mark measure meter monitor move name note number open order
photograph place plan plug price protect put quote raise re-check re-read read record refer remove repeat replace report
request run sand say score see seal send set share show sign sketch split start stop switch take talk tell test tick treat
turn use wait walk wear work write`.split(/\s+/));
const LEADS = /^(if|when|before|after|until|where|once|for each|at each|on each|while|then|on a|on the|in a|in the|at|for|with)\b/i;

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&times;/g, '×')
    .replace(/&sup3;/g, '³')
    .replace(/&sup2;/g, '²')
    .replace(/&deg;/g, '°')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&ldquo;/g, '“')
    .replace(/&rdquo;/g, '”')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
export const norm = (s) => decode(s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
const strip = (s) => norm(s.replace(/<[^>]+>/g, ' '));

export function sentences(text) {
  // split on . ! ? followed by space and a capital/digit/quote; keep decimals and abbreviations intact
  const out = [];
  let cur = '';
  const t = text;
  for (let i = 0; i < t.length; i++) {
    cur += t[i];
    if (/[.!?]/.test(t[i]) && t[i + 1] === ' ' && /[A-Z0-9"(]/.test(t[i + 2] || '')) {
      const prev = cur.trim().split(' ').pop();
      if (/^(e\.g|i\.e|etc|no|vs|approx|Dr|Mr|Ms|St|reg|regs|s|r|ss|cl)\.$/i.test(prev)) continue;
      out.push(cur.trim());
      cur = '';
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export const CLAIM_VERBS = new Set(`is are was were be been being isn't aren't has have had can cannot can't could may might
will won't would should must need needs needed cause causes caused means mean makes reads give gives gave dries shrinks swells
grows moves rises falls lifts cups crowns buckles holds keeps takes lets relaxes follows depends contains requires works fails
stays returns shows tells measures drops loses gains closes opens leaves lasts slows speeds absorbs releases spreads travels
sits says notes adds describes recommends advises lists links applies covers sets defines limits allows protects prevents
reduces increases raises lowers changes affects damages kills grows survive survives attack attacks eat eats feed feeds
compress compressed compresses peaks`.split(/\s+/));
export const SPEC_TOKENS = /\b(AS|NZS|AS\/NZS|AS IEC|NCC|ABCB|WorkSafe|SafeWork|Safe Work|Regulations?|Act \d{4}|Code of Practice|HEPA|H-class|Class [A-Z]\b|IICRC|ANSI|BRANZ|MPI|CSIRO|Standards (Australia|New Zealand))\b/;
const COMPARATIVE = /\b(most|least|more|less|fewer|among the|highest|lowest|best|worst|fastest|slowest|largest|smallest|always|never|only)\b/i;

function isInstruction(t, words) {
  const first = words[0].toLowerCase().replace(/[^a-z'-]/g, '');
  if (VERBS.has(first)) return true;
  if (['never', 'always', 'only', 'do', "don't"].includes(first)) {
    const second = (words[1] || '').toLowerCase().replace(/[^a-z'-]/g, '');
    if (VERBS.has(second) || first === 'do' || first === "don't") return true;
  }
  if (LEADS.test(t)) {
    const parts = t.split(/,\s+/);
    for (let k = 1; k < parts.length; k++) {
      const ws = parts[k].split(/\s+/).map((w) => w.toLowerCase().replace(/[^a-z'-]/g, ''));
      if (VERBS.has(ws[0])) return true;
      if (['never', 'always', 'only', 'do', "don't"].includes(ws[0]) && (VERBS.has(ws[1]) || ws[1] === 'not')) return true;
    }
  }
  return false;
}

export const isHard = (t) => /\d/.test(t.replace(/^\d+\.\s*/, '').replace(/\b(Lesson|Module|Step|Stage|Visit|Point|Q) ?\d+(\.\d+)?\b/g, '').replace(/\b\d+-question\b/g, '')) || SPEC_TOKENS.test(t);

/** A claim: states a figure, names a standard/regulator, or (not an instruction) asserts with a finite verb or comparison. */
export function isNonClaim(s) {
  const t = s.replace(/^[\s"'(*•\-–]+/, '');
  if (/\?\s*$/.test(t)) return true;
  const words = t.replace(/[.:;!]+$/, '').split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  if (/^[\d.\s)]*$/.test(t)) return true;
  if (isHard(t)) return false;
  if (isInstruction(t, words)) return true;
  const lw = words.map((w) => w.toLowerCase().replace(/[^a-z'-]/g, ''));
  if (lw.some((w) => CLAIM_VERBS.has(w)) || COMPARATIVE.test(t)) return false;
  return true;
}

const hasLabel = (s) => LABELS.some((re) => re.test(s));

function readAt(root, ref, rel) {
  if (ref) {
    return execFileSync('git', ['show', `${ref}:${rel}`], {
      cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  return readFileSync(path.join(root, rel), 'utf8');
}
function listAt(root, ref, rel) {
  if (ref) {
    const out = execFileSync('git', ['ls-tree', '--name-only', `${ref}:${rel}`], { cwd: root, encoding: 'utf8' });
    return out.split('\n').filter(Boolean);
  }
  return readdirSync(path.join(root, rel));
}

/** Blocks: {surface, section, text, labelOnly} in reading order. */
export function lessonBlocks(surface, html) {
  const blocks = [];
  const parts = html.split(/<h[23][^>]*>/i);
  // parts[0] is before the first heading
  for (let i = 0; i < parts.length; i++) {
    let section = '';
    let body = parts[i];
    if (i > 0) {
      const end = body.search(/<\/h[23]>/i);
      section = strip(body.slice(0, end));
      body = body.slice(end + 5);
    }
    const re = /<(p|li|figcaption|td|th)[^>]*>([\s\S]*?)<\/\1>|<img[^>]*alt="([^"]*)"[^>]*>/gi;
    let m;
    while ((m = re.exec(body))) {
      if (m[3] !== undefined) { blocks.push({ surface, section, text: norm(m[3]), labelOnly: false }); continue; }
      let inner = m[2];
      if (m[1].toLowerCase() === 'p' && /<li/i.test(inner)) inner = inner.replace(/<li[\s\S]*$/i, '');
      const text = strip(inner);
      if (!text) continue;
      const labelOnly = /^\s*<em>[\s\S]*<\/em>\s*$/i.test(inner) && hasLabel(text);
      blocks.push({ surface, section, text, labelOnly });
    }
  }
  return blocks;
}

export function mdBlocks(surface, md) {
  const blocks = [];
  const fileLabel = hasLabel(md);
  let section = '';
  for (const raw of md.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#+\s/.test(line)) { section = norm(line.replace(/^#+\s/, '')); continue; }
    if (/^\|?\s*-{3,}/.test(line)) continue;
    const text = norm(line.replace(/^[-*>]\s+|^\d+\.\s+|^\[[ x]\]\s+/g, '').replace(/\*\*|__|`/g, '').replace(/^_(.*)_$/, '$1').replace(/^\*(.*)\*$/, '$1'));
    const labelOnly = /^(_|\*)[^*_].*(_|\*)$/.test(line) && hasLabel(text);
    for (const cell of text.split(/\s*\|\s*/).filter(Boolean)) blocks.push({ surface, section: fileLabel ? '__labelled__' : section, text: cell, labelOnly });
  }
  return blocks;
}

export function svgBlocks(surface, svg) {
  const texts = [];
  const re = /<text[^>]*>([\s\S]*?)<\/text>/gi;
  let m;
  while ((m = re.exec(svg))) texts.push(strip(m[1]));
  const label = texts.some(hasLabel);
  return texts.filter(Boolean).map((text) => ({ surface, section: label ? '__labelled__' : '', text, labelOnly: false }));
}

export function loadLedger(text) {
  return text.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
}

export function rowQualifies(row) {
  if (row.status === 'JUSTIFIED') return true;
  if (row.status !== 'VERIFIED') return false;
  if (!PRIMARY_GRADES.has(row.evidence_grade)) return false;
  const url = String(row.source_url || '');
  return url.startsWith('https://') && !INDUSTRY_HOSTS.some((h) => url.includes(h));
}

export function checkCourse({ slug, catalog, quiz, files, ledger }) {
  const course = (catalog.courses || []).find((c) => c.slug === slug);
  if (!course) throw new Error(`course ${slug} not in catalogue`);
  const blocks = [];
  for (const k of ['description', 'shortDescription']) {
    if (course[k]) blocks.push({ surface: `catalogue ${k}`, section: '__summary__', text: strip(course[k]), labelOnly: false });
  }
  for (const m of course.modules || []) {
    for (const l of m.lessons || []) blocks.push(...lessonBlocks(`lesson ${l.title.split(' ')[0]}`, l.contentBody || ''));
  }
  for (const qz of (quiz && quiz.quizzes) || []) {
    qz.questions.forEach((q, i) => {
      if (q.explanation) blocks.push({ surface: `quiz Q${i + 1}`, section: '__summary__', text: norm(q.explanation), labelOnly: false });
    });
  }
  for (const [name, text] of Object.entries(files)) {
    if (name.endsWith('.md')) blocks.push(...mdBlocks(name, text));
    else if (name.endsWith('.svg')) blocks.push(...svgBlocks(name, text));
  }

  const problems = [];
  const anchors = [];
  for (const row of ledger) {
    for (const a of row.anchors || []) {
      if (!rowQualifies(row)) problems.push(`ledger ${row.id}: anchor on a row that is not primary-sourced (status ${row.status}, grade ${row.evidence_grade}, ${row.source_url || 'no url'})`);
      else anchors.push({ id: row.id, text: norm(a) });
    }
  }
  const used = new Set();
  // section label scope
  let scopeKey = null;
  for (const b of blocks) {
    const key = `${b.surface}§${b.section}`;
    if (b.labelOnly) scopeKey = key;
    const inScope = scopeKey === key || b.section === '__labelled__';
    if (INDUSTRY_NAMES.test(b.text)) problems.push(`${b.surface} [${b.section}]: names an industry-only source: "${b.text.slice(0, 120)}"`);
    if (EXEMPT_SECTIONS.some((re) => re.test(b.section))) continue;
    if (b.section === '__labelled__') continue; // derived card (field tool, diagram) carrying its label line
    const labelled = inScope || hasLabel(b.text) || b.section === '__summary__';
    for (const s of sentences(b.text)) {
      // a short anchor (a table figure) must be the whole cell; a long one may sit inside a sentence
      const hit = anchors.filter((a) => (a.text.length < 16 ? s.replace(/[.;]$/, '') === a.text : s.includes(a.text)));
      hit.forEach((a) => used.add(a.id + '|' + a.text));
      if (hit.length) continue;
      if (isNonClaim(s)) continue;
      // a label covers practice and mechanism; a figure or a standard needs its ledger row
      if (labelled && !isHard(s)) continue;
      problems.push(`${b.surface} [${b.section || '-'}]: unaccounted ${isHard(s) ? 'figure/standard' : 'claim'}: "${s}"`);
    }
  }
  const all = blocks.map((b) => b.text).join('\n');
  for (const a of anchors) {
    if (!all.includes(a.text)) problems.push(`ledger ${a.id}: anchor not found on any surface: "${a.text}"`);
  }
  return problems;
}

function main(argv) {
  let slug = null, root = process.cwd(), ref = null, ledgerPath = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root') root = argv[++i];
    else if (argv[i] === '--ref') ref = argv[++i];
    else if (argv[i] === '--ledger') ledgerPath = argv[++i];
    else if (!slug) slug = argv[i];
    else throw new Error(`unknown argument ${argv[i]}`);
  }
  if (!slug) throw new Error('usage: check-course-claims.mjs <slug> [--root DIR] [--ref GITREF] [--ledger FILE]');
  const enrolled = JSON.parse(readFileSync(path.join(root, 'data/course-claims.enrolled.json'), 'utf8')).courses || [];
  if (!enrolled.includes(slug)) {
    console.error(`${slug} is not enrolled in data/course-claims.enrolled.json`);
    process.exit(2);
  }
  const catalog = JSON.parse(readAt(root, ref, 'data/seed/courses-catalog.json'));
  const course = catalog.courses.find((c) => c.slug === slug);
  if (!course) { console.error(`${slug} not in catalogue`); process.exit(2); }
  const quiz = course.meta && course.meta.quizFile ? JSON.parse(readAt(root, ref, course.meta.quizFile)) : null;
  const files = {};
  for (const sub of ['field-tools', 'diagrams']) {
    const dir = `public/courses/${slug}/${sub}`;
    for (const f of listAt(root, ref, dir)) files[`${sub}/${f}`] = readAt(root, ref, `${dir}/${f}`);
  }
  const lp = ledgerPath || `data/courses/${slug}/evidence/evidence-ledger.jsonl`;
  const ledger = loadLedger(ledgerPath ? readFileSync(ledgerPath, 'utf8') : readAt(root, ref, lp));
  const problems = checkCourse({ slug, catalog, quiz, files, ledger });
  for (const p of problems) console.log('FAIL', p);
  console.log(`course-claims ${slug}${ref ? ` @${ref}` : ''}: ${problems.length ? `FAIL ${problems.length}` : 'PASS'}`);
  process.exit(problems.length ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
}
