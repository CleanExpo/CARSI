#!/usr/bin/env tsx
/**
 * GP-740 — content checks for draft courses (data/courses/<slug>/v1-draft).
 *
 * A course folder with no v1-draft keeps its lessons in data/seed only, so those are read instead
 * (GP-831). Without that, a single-course run on such a course scanned nothing and could not pass.
 *
 * Reads every draft's catalogue lessons, quiz and assessment files and markdown, and runs the
 * rules in src/lib/course-kit/draft-content-checks.ts: exposure-limit jurisdiction and dates,
 * workplace limits used as home levels, unsourced health claims, copied standard text.
 *
 * Reports how many courses, lessons and quiz questions it scanned. Exits 2 when it finds no
 * draft course at all, so an empty scan never reads as a pass.
 *
 * Usage: npx tsx scripts/check-draft-course-content.ts [--root <dir>] [--seed <dir>] [--enforce] [--json]
 *   --enforce  exit 1 on any finding (default: report only, exit 0)
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { htmlToText } from '../src/lib/course-kit/html-extract';
import {
  scanDraftBlocks,
  type DraftContentHit,
  type DraftTextBlock,
} from '../src/lib/course-kit/draft-content-checks';

export interface DraftScanResult {
  courses: number;
  lessons: number;
  quizQuestions: number;
  documents: number;
  hits: DraftContentHit[];
}

function isDir(p: string): boolean {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

type Lesson = { id?: string; title?: string; contentBody?: string };
type Module = { title?: string; lessons?: Lesson[] };
type Course = { slug?: string; title?: string; modules?: Module[] };
type Question = { questionText?: string; options?: string[]; explanation?: string };

function questionsOf(json: unknown): Question[] {
  const out: Question[] = [];
  const visit = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (v && typeof v === 'object') {
      const o = v as Record<string, unknown>;
      if (typeof o.questionText === 'string') out.push(o as Question);
      else Object.values(o).forEach(visit);
    }
  };
  visit(json);
  return out;
}

/** The courses in a catalogue file: either a bare list or { courses: [...] }. */
function coursesOf(json: unknown): Course[] {
  return (Array.isArray(json) ? json : (json as { courses?: Course[] }).courses) ?? [];
}

export function scanDraftCourses(root = 'data/courses', seedDir = 'data/seed'): DraftScanResult {
  const result: DraftScanResult = {
    courses: 0,
    lessons: 0,
    quizQuestions: 0,
    documents: 0,
    hits: [],
  };
  let slugs: string[] = [];
  try {
    slugs = readdirSync(root).sort();
  } catch {
    return result;
  }
  const blocks: DraftTextBlock[] = [];
  const addTitle = (course: string, where: string, title?: string) => {
    if (title) blocks.push({ where: `${where} (title)`, kind: 'title', text: '', title, course });
  };
  const addLessons = (slug: string, path: string, list: Course[]) => {
    for (const course of list) {
      addTitle(slug, path, course.title);
      for (const mod of course.modules ?? []) {
        addTitle(slug, `${path} › ${mod.title}`, mod.title);
        for (const lesson of mod.lessons ?? []) {
          result.lessons++;
          const raw = lesson.contentBody ?? '';
          blocks.push({
            where: `${path} › ${mod.title ?? '?'} › ${lesson.title ?? lesson.id ?? '?'}`,
            kind: 'lesson',
            course: slug,
            title: lesson.title,
            text: htmlToText(raw),
            raw,
          });
        }
      }
    }
  };
  const addQuestions = (slug: string, path: string, json: unknown) =>
    questionsOf(json).forEach((q, i) => {
      result.quizQuestions++;
      const typed = [q.questionText, ...(q.options ?? []), q.explanation].filter(Boolean).map(String);
      blocks.push({
        where: `${path} › question ${i + 1}`,
        kind: 'quiz',
        course: slug,
        text: typed.map((t) => htmlToText(t)).join(' '),
        raw: typed.join('\n'),
      });
    });

  const seedPath = join(seedDir, 'courses-catalog.json');
  const seedCourses = existsSync(seedPath)
    ? coursesOf(JSON.parse(readFileSync(seedPath, 'utf8')) as unknown)
    : [];
  for (const slug of slugs) {
    const dir = join(root, slug, 'v1-draft');
    if (!isDir(dir)) {
      const seeded = isDir(join(root, slug)) ? seedCourses.filter((c) => c.slug === slug) : [];
      if (seeded.length === 0) continue;
      result.courses++;
      addLessons(slug, `${seedPath} › ${slug}`, seeded);
      for (const kind of ['quiz', 'assessment']) {
        const path = join(seedDir, `${slug}-${kind}.json`);
        if (existsSync(path)) addQuestions(slug, path, JSON.parse(readFileSync(path, 'utf8')) as unknown);
      }
      continue;
    }
    result.courses++;
    for (const file of readdirSync(dir).sort()) {
      const path = join(dir, file);
      if (isDir(path)) continue;
      const ext = extname(file);
      if (ext === '.md') {
        result.documents++;
        // One block per paragraph: section references spread across a whole research pack
        // must not add up to a "pasted standard" signature that no single passage has.
        readFileSync(path, 'utf8')
          .split(/\n\s*\n/)
          .forEach((para, i) => {
            const text = para.replace(/\s+/g, ' ').trim();
            if (text)
              blocks.push({ where: `${path} › paragraph ${i + 1}`, kind: 'doc', text, raw: para });
          });
        continue;
      }
      if (ext !== '.json') continue;
      const json = JSON.parse(readFileSync(path, 'utf8')) as unknown;
      if (file === 'courses-catalog.json') {
        addLessons(slug, path, coursesOf(json));
        continue;
      }
      addQuestions(slug, path, json);
    }
  }
  result.hits = scanDraftBlocks(blocks);
  return result;
}

function main(argv: string[]): number {
  const rootIdx = argv.indexOf('--root');
  const root = rootIdx >= 0 ? argv[rootIdx + 1] : 'data/courses';
  const seedIdx = argv.indexOf('--seed');
  const seedDir = seedIdx >= 0 ? argv[seedIdx + 1] : 'data/seed';
  const enforce = argv.includes('--enforce');
  const r = scanDraftCourses(root, seedDir);
  if (argv.includes('--json')) {
    console.log(JSON.stringify(r, null, 2));
  } else {
    console.log(
      `Draft course content check (GP-740): scanned ${r.courses} draft course(s), ${r.lessons} lesson(s), ` +
        `${r.quizQuestions} quiz question(s), ${r.documents} document(s).`
    );
    for (const h of r.hits) {
      console.log(`\n[${h.rule}] ${h.where}\n  ${h.message}\n  > ${h.sample}`);
    }
    console.log(
      `\n${r.hits.length} finding(s).${enforce ? '' : ' Report only; pass --enforce to fail.'}`
    );
  }
  if (r.courses === 0 || r.lessons + r.quizQuestions === 0) {
    console.error(`No draft course content found under ${root}; refusing to report a pass.`);
    return 2;
  }
  return enforce && r.hits.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main(process.argv.slice(2)));
}
