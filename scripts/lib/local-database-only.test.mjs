// Run: node --test scripts/lib/local-database-only.test.mjs
// No database is touched: the address is one that cannot exist, and the refusal comes first.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { notLocalReason } from './local-database-only.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (name) => readFileSync(join(root, 'scripts', name), 'utf8');
const scripts = readdirSync(join(root, 'scripts')).filter(
  (f) => /\.(ts|mjs)$/.test(f) && !/\.test\./.test(f)
);
const guarded = scripts.filter((f) =>
  /^\s*(if \(!dryRun\) )?requireLocalDatabase\(\);/m.test(read(f))
);

// Scripts that delete courses, modules or lessons and may run on the live database, and why.
const OTHER_CONTROLS = {
  'import-course-safe.ts': 'the approved importer: previews by default and keeps learner progress',
  'seed-courses-catalog.ts':
    'uses the current catalogue; refuses without --legacy-destructive-replace',
  'cleanup-placeholder-seed-courses.ts': 'removes named placeholder courses only, with --apply',
  'delete-wp-duplicate-monitoring-course.ts': 'removes one named duplicate; writes no lesson text',
};

test('only a plain local Postgres address is accepted', () => {
  for (const ok of [
    'postgresql://u:p@localhost:5432/carsi',
    'postgres://u:p@127.0.0.1/carsi?schema=public',
    'postgresql://u:p@[::1]:5432/carsi',
  ]) {
    assert.equal(notLocalReason(ok), null, ok);
  }
  for (const bad of [
    undefined,
    '',
    'not an address',
    'mysql://u:p@localhost/carsi',
    'postgresql://u:p@db.example.com:25060/carsi',
    'postgresql://u:p@localhost.example.com/carsi',
    'postgresql://localhost:p@db.example.com/carsi',
    'postgresql://u:p@localhost/carsi?host=db.example.com',
    'postgresql://u:p@localhost/carsi?HOSTADDR=203.0.113.9',
  ]) {
    assert.ok(notLocalReason(bad), String(bad));
  }
});

test('every script that deletes course content is guarded or has a stated control', () => {
  const deletes = scripts.filter((f) => /lms(Course|Module|Lesson)\.delete(Many)?\(/.test(read(f)));
  assert.ok(
    deletes.length >= 18,
    `found only ${deletes.length} scripts, so this check may be broken`
  );
  const missing = deletes.filter((f) => !guarded.includes(f) && !(f in OTHER_CONTROLS));
  assert.deepEqual(missing, []);
});

test(
  'each guarded script stops on a remote database before it connects',
  { timeout: 300_000 },
  () => {
    assert.ok(guarded.length >= 15, `found only ${guarded.length} guarded scripts`);
    const empty = join(mkdtempSync(join(tmpdir(), 'local-db-only-')), 'empty.env');
    writeFileSync(empty, '');
    for (const f of guarded) {
      const r = spawnSync(
        process.execPath,
        ['--import', 'tsx', join(root, 'scripts', f), '--replace'],
        {
          cwd: root,
          encoding: 'utf8',
          timeout: 60_000,
          env: {
            ...process.env,
            DOTENV_CONFIG_PATH: empty,
            DATABASE_URL: 'postgresql://x:x@remote-test.invalid:1/none',
          },
        }
      );
      const out = `${r.stdout}${r.stderr}`;
      assert.equal(r.status, 1, `${f}: ${out}`);
      assert.match(out, /refusing: DATABASE_URL is not on this computer/, f);
      assert.doesNotMatch(out, /remote-test\.invalid|Replaced|Created|Removed existing/, f);
    }
  }
);
