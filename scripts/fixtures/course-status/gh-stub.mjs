// A stand-in for `gh`. Reached through COURSE_STATUS_GH='["node","<this file>"]'.
// STUB_DIR holds gh.json: { "run list": {stdout, exit, sleepMs}, "pr list": {...} }. Every call is
// appended to STUB_DIR/calls.log as one JSON line with its argv and pid, so a test can prove the
// stub was reached and that the process is gone afterwards.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.env.STUB_DIR;
const argv = process.argv.slice(2);
fs.appendFileSync(path.join(dir, 'calls.log'), `${JSON.stringify({ argv, pid: process.pid })}\n`);
const table = JSON.parse(fs.readFileSync(path.join(dir, 'gh.json'), 'utf8'));
const key = `${argv[0]} ${argv[1]}`;
const r = table[key];
if (!r) {
  process.stderr.write(`gh stub: no response for "${key}"\n`);
  process.exit(3);
}
const finish = () => {
  if (r.stdout !== undefined) process.stdout.write(r.stdout);
  process.exit(r.exit ?? 0);
};
if (r.sleepMs) setTimeout(finish, r.sleepMs);
else finish();
