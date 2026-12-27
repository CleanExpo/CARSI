#!/usr/bin/env node
/**
 * Turns a course's spoken script and the timings from render.py into the JSON the lesson page reads.
 *
 * Usage: node scripts/watch-listen/build-lessons-json.mjs <slug> <timings.json> <output.json>
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [slug, timingsPath, outPath] = process.argv.slice(2);
if (!slug || !timingsPath || !outPath) {
  console.error('Usage: build-lessons-json.mjs <slug> <timings.json> <output.json>');
  process.exit(2);
}

const script = JSON.parse(readFileSync(`data/courses/${slug}/watch-listen/script.json`, 'utf8'));
const lessons = JSON.parse(readFileSync(`data/courses/${slug}/watch-listen/lessons.json`, 'utf8'));
const timings = JSON.parse(readFileSync(timingsPath, 'utf8'));
const media = `/courses/${slug}/media`;

const out = lessons.map(({ module, lessonId, experienceId, practiceLabel }) => {
  const { listen } = script[module];
  const { videoSeconds, audioSeconds, starts } = timings[module];
  if (starts.length !== listen.length) {
    throw new Error(`Lesson ${module}: ${starts.length} timings for ${listen.length} paragraphs`);
  }
  return {
    lessonId,
    experienceId,
    practiceLabel,
    media: {
      kind: 'lesson-media',
      label: 'Watch or listen to this lesson',
      video: {
        src: `${media}/m${module}.mp4`,
        poster: `${media}/m${module}-poster.webp`,
        captions: `${media}/m${module}.vtt`,
        durationSeconds: videoSeconds,
      },
      audio: {
        src: `${media}/m${module}.mp3`,
        durationSeconds: audioSeconds,
        transcript: listen.map((text, i) => ({ start: starts[i], text })),
      },
    },
  };
});
writeFileSync(outPath, `${JSON.stringify(out, null, 2)}\n`);
console.log(`${out.length} lessons written to ${outPath}`);
