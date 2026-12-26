import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

/** MQ-005: prerequisites fetch failure must not set unlocked. */
describe('EnrolButton prerequisite fail-closed', () => {
  it('uses check_failed on prerequisites API error', () => {
    const src = readFileSync(join(process.cwd(), 'src/components/lms/EnrolButton.tsx'), 'utf8');
    expect(src).toContain("setPrereqState('check_failed')");
    expect(src).not.toMatch(/\.catch\([^)]*\)[\s\S]{0,80}setPrereqState\('unlocked'\)/);
  });
});
