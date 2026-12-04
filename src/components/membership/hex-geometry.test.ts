import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  adaptPixelBudget,
  atlasLayout,
  axialRound,
  axialToWorld,
  cellAt,
  chooseHexMode,
  HEX_COURSE_IMAGES,
  HEX_COURSE_TILES,
  HEX_FULL_BUDGET,
  HEX_MIN_PIXELS,
  HEX_PIXEL_BUDGET,
  INSPECTED_IMAGES,
  TILE_HASH,
  tileCourseIndex,
} from './hex-geometry';

describe('hex geometry', () => {
  it('maps every cell centre (and points near it) back to the same cell', () => {
    for (let q = -6; q <= 6; q++) {
      for (let r = -6; r <= 6; r++) {
        const [x, y] = axialToWorld([q, r]);
        expect(cellAt(x, y)).toEqual([q, r]);
        // 0.45 is inside the hexagon's inscribed circle (apothem 0.5) in every direction.
        for (let a = 0; a < 6; a++) {
          const ang = (a * Math.PI) / 3 + 0.2;
          expect(cellAt(x + 0.45 * Math.cos(ang), y + 0.45 * Math.sin(ang))).toEqual([q, r]);
        }
      }
    }
  });

  it('places the six neighbours exactly one unit away', () => {
    const [cx, cy] = axialToWorld([0, 0]);
    const nbrs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [-1, 1],
      [1, -1],
    ];
    for (const n of nbrs) {
      const [x, y] = axialToWorld(n);
      expect(Math.hypot(x - cx, y - cy)).toBeCloseTo(1, 10);
    }
  });

  it('cube rounding always returns a valid cube coordinate', () => {
    for (let i = 0; i < 500; i++) {
      const q = Math.sin(i) * 9.3;
      const r = Math.cos(i * 1.7) * 7.1;
      const [rq, rr] = axialRound(q, r);
      expect(Number.isInteger(rq) && Number.isInteger(rr)).toBe(true);
    }
  });

  it('assigns courses deterministically, in range, and uses every course on screen', () => {
    const n = HEX_COURSE_IMAGES.length;
    const seen = new Set<number>();
    for (let q = -20; q <= 20; q++) {
      for (let r = -12; r <= 12; r++) {
        const idx = tileCourseIndex(q, r, n);
        expect(idx).toBe(tileCourseIndex(q, r, n));
        expect(idx >= 0 && idx < n).toBe(true);
        seen.add(idx);
      }
    }
    expect(seen.size).toBe(n);
  });

  it('keeps the shader hash in lock-step with the CPU hash', () => {
    const src = readFileSync(path.join(__dirname, 'hex-renderer.ts'), 'utf8');
    expect(src).toContain('${TILE_HASH.a}u');
    expect(src).toContain('${TILE_HASH.b}u');
    expect(src).toContain('${TILE_HASH.c}u');
    expect(src).toMatch(/h \^= h >> 13u;[\s\S]*h \*= \$\{TILE_HASH\.c\}u;[\s\S]*h \^= h >> 16u;/);
    expect(TILE_HASH).toEqual({ a: 73856093, b: 19349663, c: 1274126177 });
  });

  it('lays the atlas out with a unique slot for every course', () => {
    for (const n of [1, 2, 5, 24, 30]) {
      const { cols, rows } = atlasLayout(n);
      expect(cols * rows).toBeGreaterThanOrEqual(n);
      expect(cols * (rows - 1)).toBeLessThan(n);
    }
  });

  it('uses only inspected hero-tile crops, each naming a course (publication is checked live by npm run check:hero-tiles)', () => {
    // Full-branch reviews: whole course images carried stray lettering (one read like a discipline
    // acronym) and the list of inspected images used to be derived from the tiles themselves.
    for (const tile of HEX_COURSE_TILES) {
      expect(tile.image).toMatch(/^\/images\/hero-tiles\/[a-z0-9-]+\.webp$/);
      expect(INSPECTED_IMAGES as readonly string[]).toContain(tile.image);
      expect(tile.course, tile.image).toMatch(/^[a-z0-9-]+$/);
    }
    expect(new Set(HEX_COURSE_TILES.map((t) => t.image)).size).toBe(HEX_COURSE_TILES.length);
  });

  it('lists exactly the crops the build script cuts, and no other file sits in the tile folder', () => {
    const script = readFileSync(path.join(process.cwd(), 'scripts/build-hero-tiles.mjs'), 'utf8');
    const built = [...script.matchAll(/name: '([a-z0-9-]+)'/g)].map(
      (m) => `/images/hero-tiles/${m[1]}.webp`
    );
    expect([...INSPECTED_IMAGES].sort()).toEqual(built.sort());
    const files = readdirSync(path.join(process.cwd(), 'public/images/hero-tiles'));
    expect(files.map((f) => `/images/hero-tiles/${f}`).sort()).toEqual(built.sort());
  });

  it('lists only course images that exist in /public', () => {
    expect(new Set(HEX_COURSE_IMAGES).size).toBe(HEX_COURSE_IMAGES.length);
    for (const src of HEX_COURSE_IMAGES) {
      expect(existsSync(path.join(process.cwd(), 'public', src)), src).toBe(true);
    }
  });

  it('chooses fallback without WebGL2 and a still frame for reduced motion', () => {
    expect(chooseHexMode({ webgl2: false, reducedMotion: false })).toBe('fallback');
    expect(chooseHexMode({ webgl2: false, reducedMotion: true })).toBe('fallback');
    expect(chooseHexMode({ webgl2: true, reducedMotion: true })).toBe('static');
    expect(chooseHexMode({ webgl2: true, reducedMotion: false })).toBe('animate');
  });
});

describe('adaptPixelBudget', () => {
  const PX = 1440 * 900;
  const window = (ms: number, n = 5) => Array.from({ length: n }, () => ms);

  it('keeps the full budget while frames keep up', () => {
    expect(adaptPixelBudget(HEX_FULL_BUDGET, PX, window(16.7))).toBe(HEX_FULL_BUDGET);
    expect(adaptPixelBudget(HEX_FULL_BUDGET, PX, window(40))).toBe(HEX_FULL_BUDGET);
  });

  it('ignores one stalled frame in an otherwise fast window', () => {
    expect(adaptPixelBudget(HEX_FULL_BUDGET, PX, [200, 16.7, 16.7, 16.7, 16.7])).toBe(
      HEX_FULL_BUDGET
    );
  });

  it('cuts towards 25 ms frames when frames stay slow, at most 4x per step', () => {
    expect(adaptPixelBudget(HEX_FULL_BUDGET, PX, window(50))).toEqual({
      budget: PX / 2,
      ceiling: PX * 0.75,
    });
    // The CI software renderer measured about 400 ms a frame at 1440x900.
    expect(adaptPixelBudget(HEX_FULL_BUDGET, PX, window(400)).budget).toBe(PX / 4);
  });

  it('recovers after a sustained stall, up to the ceiling and no further', () => {
    const cut = adaptPixelBudget(HEX_FULL_BUDGET, PX, [60, 60, 60, 16.7, 16.7]);
    expect(cut.budget).toBe(Math.floor((PX * 25) / 60));
    const back = adaptPixelBudget(cut, cut.budget, window(16.7));
    expect(back).toEqual({ budget: PX * 0.75, ceiling: PX * 0.75 });
    expect(adaptPixelBudget(back, back.budget, window(16.7))).toBe(back);
  });

  it('a device cut to about 25 ms frames stays where it is', () => {
    const cut = adaptPixelBudget(HEX_FULL_BUDGET, PX, window(400));
    expect(adaptPixelBudget(cut, cut.budget, window(25))).toBe(cut);
  });

  it('never drops below the floor and ignores unusable input', () => {
    const quarter = { budget: PX / 4, ceiling: PX / 4 };
    expect(adaptPixelBudget(quarter, PX / 4, window(400)).budget).toBe(HEX_MIN_PIXELS);
    expect(adaptPixelBudget(HEX_FULL_BUDGET, 0, window(400))).toBe(HEX_FULL_BUDGET);
    expect(adaptPixelBudget(HEX_FULL_BUDGET, PX, window(Number.NaN))).toBe(HEX_FULL_BUDGET);
    expect(adaptPixelBudget(HEX_FULL_BUDGET, PX, [])).toBe(HEX_FULL_BUDGET);
    expect(HEX_FULL_BUDGET.budget).toBe(HEX_PIXEL_BUDGET);
  });
});
