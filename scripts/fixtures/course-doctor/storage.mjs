// Only isolated doctor test children receive this fixture. Never change the parent environment.
import { after } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'doctor storage '));
after(() => fs.rmSync(dir, { recursive: true, force: true }));
const probe = path.join(dir, 'diskutil.mjs');
fs.writeFileSync(probe, `
  import assert from 'node:assert/strict';
  assert.deepEqual(process.argv.slice(2), ['info', '26197317-E479-4856-A823-11F9999EC1CD']);
  console.log('Mounted: Yes');
`);

export function doctorTestEnv(overrides = {}) {
  return {
    ...process.env,
    COURSE_DOCTOR_VOLUMES_DIR: dir,
    COURSE_DOCTOR_DISKUTIL: probe,
    ...overrides,
  };
}
