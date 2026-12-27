#!/usr/bin/env node
/**
 * Read the words in a video, to review it for data/video/course-video-claims.json.
 *
 *   npm run scan:video-claims -- <file or URL> ...
 *
 * Needs ffmpeg and tesseract. Set WHISPER_MODEL to a whisper.cpp model file (and have whisper-cli)
 * to transcribe the speech too. Writes one frame every 1.5 seconds to a temporary folder. OCR
 * misreads small or animated words, so look at the frames; do not rely on the text alone.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STEP_SECONDS = 1.5;
const run = (command, args) =>
  execFileSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'inherit'] })
    .replace(/\s+/g, ' ')
    .trim();

const videos = process.argv.slice(2);
if (videos.length === 0) {
  console.error('Usage: scan-video-claims.mjs <file or URL> ...');
  process.exit(2);
}
for (const video of videos) {
  const dir = mkdtempSync(join(tmpdir(), 'video-claims-'));
  run('ffmpeg', ['-v', 'error', '-i', video, '-vf', `fps=1/${STEP_SECONDS},scale=1280:-2`, join(dir, '%04d.jpg')]);
  console.log(`\n${video}\nframes: ${dir}`);
  let previous = '';
  for (const [i, frame] of readdirSync(dir).sort().entries()) {
    const text = run('tesseract', [join(dir, frame), '-', '--psm', '11', 'quiet']);
    if (text !== previous) console.log(`${(i * STEP_SECONDS).toFixed(1)}s ${text}`);
    previous = text;
  }
  if (process.env.WHISPER_MODEL) {
    const wav = join(dir, 'speech.wav');
    run('ffmpeg', ['-v', 'error', '-i', video, '-ar', '16000', '-ac', '1', wav]);
    console.log(`speech: ${run('whisper-cli', ['-m', process.env.WHISPER_MODEL, '-nt', '-np', '-f', wav])}`);
  } else {
    console.log('speech: NOT CHECKED (set WHISPER_MODEL)');
  }
}
