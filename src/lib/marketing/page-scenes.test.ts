import { existsSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import manifest from '../../../config/media.manifest.json';
import { PAGE_SCENE_LIST, getIndustryScene } from './page-scenes';

const manifestText = JSON.stringify(manifest);

describe('public page scenes', () => {
  it.each(PAGE_SCENE_LIST)('$key uses a listed, always-public photo with alt text', ({ src, alt }) => {
    // Files under /courses/ are refused to the public while their course is a draft (GP-730).
    expect(src.startsWith('/images/')).toBe(true);
    expect(existsSync(path.join(process.cwd(), 'public', src))).toBe(true);
    expect(manifestText).toContain(src.slice(1));
    expect(alt.length).toBeGreaterThan(10);
  });

  it('returns null for an industry without a photo', () => {
    expect(getIndustryScene('not-an-industry')).toBeNull();
  });
});
