// Imported FIRST by every course-tool test file. It moves the temp folder for this process and
// every child to a path with a space in it, so a path pasted unquoted into a command fails on
// every machine, not only on the Mac Mini (whose external drive is "/Volumes/Mini Mini 2T Storage").
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const base = os.tmpdir();
if (!base.includes(' ')) {
  const spaced = fs.mkdtempSync(path.join(base, 'course tools '));
  for (const k of ['TMPDIR', 'TEMP', 'TMP']) process.env[k] = spaced;
  process.on('exit', () => fs.rmSync(spaced, { recursive: true, force: true, maxRetries: 3 }));
}
if (!os.tmpdir().includes(' ')) throw new Error(`spaced-tmp: temp folder has no space: ${os.tmpdir()}`);
export const SPACED_TMP = os.tmpdir();
