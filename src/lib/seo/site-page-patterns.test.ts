import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { SITE_PAGE_PATTERNS } from './site-page-patterns';

function walkedPages(): string[] {
  const appDir = join(process.cwd(), 'app');
  const pages: string[] = [];
  const walk = (dir: string, urlParts: string[]) => {
    const names = readdirSync(dir);
    if (names.includes('page.tsx') || names.includes('page.ts')) {
      pages.push(`/${urlParts.join('/')}`);
    }
    for (const name of names) {
      const full = join(dir, name);
      if (!statSync(full).isDirectory()) continue;
      walk(full, name.startsWith('(') ? urlParts : [...urlParts, name]);
    }
  };
  walk(appDir, []);
  return pages.sort();
}

describe('site page patterns', () => {
  it('matches every page under app/', () => {
    expect([...SITE_PAGE_PATTERNS]).toEqual(walkedPages());
  });
});
