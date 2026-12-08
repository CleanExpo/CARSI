import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  PUBLIC_ROUTE_FAMILIES,
  PUBLIC_STATIC_ROUTE_FILE_COUNT,
  SITE_TOTAL_PAGE_FILE_COUNT,
} from '@/lib/marketing/public-route-inventory';

function countPageFiles(): number {
  let n = 0;
  const walk = (dir: string) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (ent.name === 'page.tsx') n += 1;
    }
  };
  walk(path.join(process.cwd(), 'app'));
  return n;
}

describe('public route inventory (UX audit)', () => {
  it('matches documented public static route file total', () => {
    const fromMeta = PUBLIC_ROUTE_FAMILIES.reduce((sum, f) => sum + f.staticPageFiles, 0);
    expect(fromMeta).toBe(PUBLIC_STATIC_ROUTE_FILE_COUNT);
    expect(PUBLIC_STATIC_ROUTE_FILE_COUNT).toBe(97);
  });

  it('matches total site page file count in app/', () => {
    expect(countPageFiles()).toBe(SITE_TOTAL_PAGE_FILE_COUNT);
  });

  it('lists every public marketing family required by audit scope', () => {
    const ids = new Set(PUBLIC_ROUTE_FAMILIES.map((f) => f.id));
    for (const required of [
      'homepage',
      'courses',
      'pathways',
      'industries',
      'role-guides',
      'ccw',
      'events',
      'legal-trust',
    ] as const) {
      expect(ids.has(required)).toBe(true);
    }
    expect(PUBLIC_ROUTE_FAMILIES.find((f) => f.id === 'legal-trust')?.staticPageFiles).toBe(8);
  });
});
