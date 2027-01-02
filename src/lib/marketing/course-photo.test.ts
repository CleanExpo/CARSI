import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { cardSizedThumbnail, COURSE_PHOTO_FILES, courseFallbackPhoto } from './course-photo';

describe('course card photos', () => {
  const manifest = readFileSync('config/media.manifest.json', 'utf8');

  it.each([...COURSE_PHOTO_FILES, courseFallbackPhoto({ title: 'x' })])(
    '%s exists and is in the media manifest',
    (src) => {
      expect(existsSync(join('public', src))).toBe(true);
      expect(manifest).toContain(`"${src}"`);
    }
  );

  it('prefers the title over the category', () => {
    expect(
      courseFallbackPhoto({ title: 'Level 2 — Mould Remediation', category: 'Water Restoration' })
    ).toContain('mould-remediation-level-2');
    expect(courseFallbackPhoto({ title: 'Basics', category: 'Carpet Cleaning' })).toContain(
      'carpet-cleaning-basics'
    );
  });

  it('asks Cloudinary for a card-sized image and leaves every other URL alone', () => {
    const base = 'https://res.cloudinary.com/demo/image/upload/';
    expect(cardSizedThumbnail(`${base}v17/a.png`)).toBe(
      `${base}f_auto,q_auto,c_limit,w_800/v17/a.png`
    );
    for (const url of [`${base}w_200/v17/a.png`, '/courses/a/hero.webp', 'https://x.test/a.png'])
      expect(cardSizedThumbnail(url)).toBe(url);
  });
});
