#!/usr/bin/env node
/**
 * Must-appear terms: a fact a lesson states must also appear on the diagram, field sheet
 * or quiz question that carries the same step.
 *
 * WHY THIS EXISTS. The timber floor course types each fact by hand in the lesson, the
 * diagram, the field sheet and the quiz. Round 1 of its pairing review (GP-853) fixed the
 * lesson text; round 2 found the copies had drifted: the safety diagram lost "assess before
 * lifting" and never named asbestos, and peaking was added to lesson 3.2 but not to the
 * diagram, the sheets or the quiz explanation, so a peaked floor would be priced as
 * permanent set. The full fix is one facts file per course that generates every copy
 * (GP-864). Until then, data/course-must-appear.json lists the terms each copy must carry.
 *
 * Usage:
 *   node scripts/check-course-must-appear.mjs [--config FILE] [--root DIR] [--ref GITREF] [--course SLUG]
 *   --course checks only that course's rules (course-doctor runs it this way); a course with
 *   no rules has nothing to check and passes. Without --course, an empty rule list is exit 2.
 *   --ref reads every file as it was at GITREF (git show), so the check can be watched
 *   failing on an older commit without checking it out.
 *
 * A rule may also list "forbidden" terms: superseded wording that must not come back. Round 1 of
 * the fire and smoke #1515 pairing found a field card still carrying a rule the lesson had already
 * corrected, while the copy-comparison test stayed green. "lessonTitle" scopes a rule to one
 * lesson's visible text in a catalogue file (courses[].slug = rule.course), so one lesson is
 * checked on its own instead of the whole catalogue.
 *
 * Exit: 0 every rule holds; 1 at least one term missing or a forbidden term present; 2 the check could not run
 * (no rules, a file missing, a quiz question not found). A rule it cannot read is never
 * a pass.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

function parseArgs(argv) {
  const out = { config: 'data/course-must-appear.json', root: process.cwd(), ref: null, course: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--config') out.config = argv[++i];
    else if (a === '--root') out.root = argv[++i];
    else if (a === '--ref') out.ref = argv[++i];
    else if (a === '--course') {
      out.course = argv[++i];
      if (!out.course) throw new Error('--course needs a slug');
    }
    else throw new Error(`unknown argument: ${a}`);
  }
  return out;
}

function readAt(root, ref, rel) {
  if (ref) {
    return execFileSync('git', ['show', `${ref}:${rel}`], {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  return readFileSync(path.join(root, rel), 'utf8');
}

const decode = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&nbsp;/g, ' ');

/** Visible text of an HTML lesson body: tags removed, common entities decoded. */
export function htmlVisibleText(html) {
  return decode(html.replace(/<[^>]+>/g, ' '));
}

function findLesson(catalogue, slug, title) {
  const course = (catalogue.courses ?? []).find((c) => c.slug === slug);
  if (!course) return { error: `course "${slug}" not in the catalogue` };
  const hits = (course.modules ?? []).flatMap((m) => m.lessons ?? []).filter((l) => l.title === title);
  if (hits.length !== 1) return { error: `expected 1 lesson titled "${title}", found ${hits.length}` };
  return { text: htmlVisibleText(String(hits[0].contentBody ?? '')) };
}

/** Visible text of an SVG: the <text> elements only (title and desc are not seen on the page). */
export function svgVisibleText(svg) {
  const parts = [];
  for (const m of svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) {
    parts.push(decode(m[1].replace(/<[^>]+>/g, '')).trim());
  }
  return parts.join(' \n ');
}

function findQuestions(node, acc = []) {
  if (Array.isArray(node)) node.forEach((n) => findQuestions(n, acc));
  else if (node && typeof node === 'object') {
    if (typeof node.questionText === 'string') acc.push(node);
    Object.values(node).forEach((v) => findQuestions(v, acc));
  }
  return acc;
}

/** Returns { findings: string[], errors: string[] } */
export function checkRules(rules, read) {
  const findings = [];
  const errors = [];
  if (!Array.isArray(rules) || rules.length === 0) {
    errors.push('no rules to check');
    return { findings, errors };
  }
  for (const rule of rules) {
    const where = `${rule.course} lesson ${rule.lesson}: ${rule.file}`;
    let raw;
    try {
      raw = read(rule.file);
    } catch (e) {
      errors.push(`${where}: cannot read (${String(e.message).split('\n')[0]})`);
      continue;
    }
    let text;
    if (rule.lessonTitle) {
      let found;
      try {
        found = findLesson(JSON.parse(raw), rule.course, rule.lessonTitle);
      } catch (e) {
        errors.push(`${where}: not valid JSON (${e.message})`);
        continue;
      }
      if (found.error) {
        errors.push(`${where}: ${found.error}`);
        continue;
      }
      text = found.text;
    } else if (rule.quizQuestion) {
      let qs;
      try {
        qs = findQuestions(JSON.parse(raw));
      } catch (e) {
        errors.push(`${where}: not valid JSON (${e.message})`);
        continue;
      }
      const hit = qs.filter((q) => q.questionText.includes(rule.quizQuestion));
      if (hit.length !== 1) {
        errors.push(`${where}: expected 1 question containing "${rule.quizQuestion}", found ${hit.length}`);
        continue;
      }
      text = `${hit[0].questionText}\n${hit[0].explanation ?? ''}`;
    } else if (rule.file.endsWith('.svg')) {
      text = svgVisibleText(raw);
    } else {
      text = raw;
    }
    const lower = text.toLowerCase().replace(/\s+/g, ' ');
    for (const term of rule.terms ?? []) {
      if (!lower.includes(term.toLowerCase())) findings.push(`${where}: missing "${term}"`);
    }
    for (const term of rule.forbidden ?? []) {
      if (lower.includes(term.toLowerCase().replace(/\s+/g, ' '))) findings.push(`${where}: superseded wording present "${term}"`);
    }
    if (!(rule.terms?.length || rule.forbidden?.length)) errors.push(`${where}: rule lists no terms`);
  }
  return { findings, errors };
}

function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(`check-course-must-appear: ${e.message}`);
    process.exit(2);
  }
  let config;
  try {
    config = JSON.parse(readFileSync(path.resolve(args.root, args.config), 'utf8'));
  } catch (e) {
    console.error(`check-course-must-appear: cannot read config ${args.config}: ${e.message}`);
    process.exit(2);
  }
  let rules = config.rules;
  if (args.course) {
    if (!Array.isArray(rules)) {
      console.error('check-course-must-appear: the config needs a rules list');
      process.exit(2);
    }
    rules = rules.filter((r) => r.course === args.course);
    if (rules.length === 0) {
      console.log(`check-course-must-appear: no rules for ${args.course}; nothing to check`);
      return;
    }
  }
  const { findings, errors } = checkRules(rules, (rel) => readAt(args.root, args.ref, rel));
  const label = `${args.course ? ` for ${args.course}` : ''}${args.ref ? ` at ${args.ref}` : ''}`;
  for (const e of errors) console.error(`ERROR ${e}`);
  for (const f of findings) console.log(`${f.includes(': superseded wording present') ? 'FORBIDDEN' : 'MISSING'} ${f}`);
  if (errors.length) {
    console.error(`check-course-must-appear${label}: could not check ${errors.length} rule(s); not a pass`);
    process.exit(2);
  }
  if (findings.length) {
    console.log(`check-course-must-appear${label}: ${findings.length} finding(s) in ${rules.length} rules`);
    process.exit(1);
  }
  console.log(`check-course-must-appear${label}: ${rules.length} rules, 0 missing`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main();
