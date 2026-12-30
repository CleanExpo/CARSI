import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { htmlToText } from '@/lib/course-kit/html-extract';

interface Course {
  slug: string;
  meta?: { measuredLength?: string; measuredWords?: number } | null;
  modules: Array<{ lessons: Array<{ contentType: string; contentBody?: string | null }> }>;
}

const { courses } = JSON.parse(
  readFileSync(join(process.cwd(), 'data/seed/courses-catalog.json'), 'utf8')
) as { courses: Course[] };

const SOURCES_LIST =
  /<h\d[^>]*>\s*(?:Sources|References)[^<]*<\/h\d>\s*(?:<p>.*?<\/p>\s*)?<(ul|ol)[^>]*>.*?<\/\1>/gis;

/** Words in the teaching lessons, with or without their sources lists; quiz lessons left out. */
function wordCount(course: Course, sources: boolean): number {
  return course.modules
    .flatMap((m) => m.lessons)
    .filter((l) => l.contentType !== 'quiz')
    .map((l) => (sources ? (l.contentBody ?? '') : (l.contentBody ?? '').replace(SOURCES_LIST, '')))
    .map((body) => htmlToText(body.replace(/<[^>]*>/g, ' ')))
    .reduce((n, text) => n + text.split(/\s+/).filter(Boolean).length, 0);
}

describe('meta.measuredLength', () => {
  const measured = courses.filter((c) => /^[\d,]+ words\b/.test(c.meta?.measuredLength ?? ''));

  it('is used by some courses, so the check below looks at something', () => {
    expect(measured.length).toBeGreaterThan(0);
  });

  it.each(measured.map((c) => [c.slug, c] as const))('%s states its real length', (_, course) => {
    const stated = Number(/^[\d,]+/.exec(course.meta!.measuredLength!)![0].replaceAll(',', ''));
    expect(stated).toBe(wordCount(course, true));
  });
});

describe('meta.measuredWords (sources lists left out)', () => {
  const measured = courses.filter((c) => typeof c.meta?.measuredWords === 'number');

  it('is used by some courses, so the check below looks at something', () => {
    expect(measured.length).toBeGreaterThan(0);
  });

  it.each(measured.map((c) => [c.slug, c] as const))('%s states its real length', (_, course) => {
    expect(course.meta!.measuredWords).toBe(wordCount(course, false));
  });
});
