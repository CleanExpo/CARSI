import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import { MAX_PNG_SIDE, canonicalPng, decodePng, encodePng } from './png-canonical';

const ROOT = process.cwd(); // vitest runs from the repository root
const SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// The repository-wide round trip decodes every tracked PNG twice in pure JavaScript. On GitHub's runner it
// fits in the 15 s default; on the Mac Mini that issues release receipts it took longer and timed out
// (19/12 and 21/12/2026), failing every CARSI receipt there. Same assertions, longer budget.
const REPO_WIDE_TIMEOUT_MS = 120_000;

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), 8 + data.length);
  return out;
}

function ihdr(width: number, height: number, depth = 8, colour = 2, interlace = 0): Buffer {
  const d = Buffer.alloc(13);
  d.writeUInt32BE(width, 0);
  d.writeUInt32BE(height, 4);
  d.set([depth, colour, 0, 0, interlace], 8);
  return chunk('IHDR', d);
}

/** Known pixels, 3 bytes each (RGB). */
function pixelsOf(width: number, height: number): Buffer {
  const px = Buffer.alloc(width * height * 3);
  for (let i = 0; i < px.length; i++) px[i] = (i * 37 + (i >> 5) * 11) & 0xff;
  return px;
}

/**
 * The FORWARD PNG filters, written here from the specification, independent of the decoder's
 * inverse: a file filtered with type f must decode back to exactly the pixels it started from.
 */
function filtered(px: Buffer, width: number, height: number, filterFor: (row: number) => number): Buffer {
  const bpp = 3;
  const stride = width * bpp;
  const out = Buffer.alloc(height * (1 + stride));
  for (let r = 0; r < height; r++) {
    const f = filterFor(r);
    out[r * (1 + stride)] = f;
    for (let i = 0; i < stride; i++) {
      const x = px[r * stride + i] ?? 0;
      const a = i >= bpp ? px[r * stride + i - bpp]! : 0;
      const b = r > 0 ? px[(r - 1) * stride + i]! : 0;
      const c = r > 0 && i >= bpp ? px[(r - 1) * stride + i - bpp]! : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      const pred = [0, a, b, (a + b) >> 1, paeth][f] ?? 0;
      out[r * (1 + stride) + 1 + i] = (x - pred) & 0xff;
    }
  }
  return out;
}

const IEND = chunk('IEND', Buffer.alloc(0));
const png = (...parts: Buffer[]) => Buffer.concat([SIG, ...parts]);
const rows = (w: number, h: number, f = 0) => filtered(pixelsOf(w, h), w, h, () => f);
const good = (w = 16, h = 12) => png(ihdr(w, h), chunk('IDAT', deflateSync(rows(w, h))), IEND);
const isPng = (f: string) => readFileSync(f).subarray(0, 8).equals(SIG);

function trackedPngs(): string[] {
  const found: string[] = [];
  for (const top of ['app', 'public', 'docs']) {
    for (const entry of readdirSync(join(ROOT, top), { recursive: true }) as string[]) {
      if (entry.toLowerCase().endsWith('.png')) found.push(join(ROOT, top, entry));
    }
  }
  return found;
}

describe('decodePng: the pixels are right', () => {
  it('decodes every filter type back to the exact pixels (forward filters written independently)', () => {
    const [w, h] = [9, 10];
    const px = pixelsOf(w, h);
    for (const pattern of [() => 0, () => 1, () => 2, () => 3, () => 4, (r: number) => r % 5]) {
      const file = png(ihdr(w, h), chunk('IDAT', deflateSync(filtered(px, w, h, pattern))), IEND);
      expect(decodePng(file).pixels.equals(px)).toBe(true);
    }
  });

  it('reads every 8-bit RGB/RGBA PNG in the repository and rebuilds the same picture (made by other tools)', () => {
    const accepted = trackedPngs().filter((f) => isPng(f) && [2, 6].includes(readFileSync(f)[25]!));
    expect(accepted.length).toBeGreaterThanOrEqual(20);
    for (const file of accepted) {
      const original = decodePng(readFileSync(file));
      const rebuilt = canonicalPng(readFileSync(file));
      expect(decodePng(rebuilt.buffer).pixels.equals(original.pixels), file).toBe(true);
      expect([rebuilt.width, rebuilt.height]).toEqual([original.width, original.height]);
    }
  }, REPO_WIDE_TIMEOUT_MS);

  it('refuses the palette PNGs in the repository with a named reason (outside the allow-list)', () => {
    const palette = trackedPngs().filter((f) => isPng(f) && readFileSync(f)[25] === 3);
    expect(palette.length).toBeGreaterThanOrEqual(1);
    for (const file of palette) expect(() => decodePng(readFileSync(file)), file).toThrow(/only 8-bit RGB or RGBA/);
  });

  it('refuses the JPEG saved under a .png name in the repository', () => {
    const named = trackedPngs().filter((f) => !isPng(f));
    expect(named.length).toBeGreaterThanOrEqual(1);
    for (const file of named) expect(() => decodePng(readFileSync(file)), file).toThrow(/bad signature/);
  });
});

describe('canonicalPng: the output is rebuilt, never copied', () => {
  it('drops an ancillary chunk and keeps the picture', () => {
    const withText = png(ihdr(16, 12), chunk('tEXt', Buffer.from('Comment\0hidden payload')), chunk('IDAT', deflateSync(rows(16, 12))), IEND);
    const out = canonicalPng(withText);
    expect(out.buffer.includes(Buffer.from('hidden payload'))).toBe(false);
    expect(decodePng(out.buffer).pixels.equals(pixelsOf(16, 12))).toBe(true);
  });

  it('writes only IHDR, IDAT and IEND', () => {
    const out = canonicalPng(good()).buffer;
    const types: string[] = [];
    for (let pos = 8; pos < out.length; pos += 12 + out.readUInt32BE(pos)) types.push(out.toString('latin1', pos + 4, pos + 8));
    expect(types).toEqual(['IHDR', 'IDAT', 'IEND']);
  });

  it('encodePng output decodes to its input', () => {
    const px = Buffer.alloc(4 * 3 * 4, 200);
    expect(decodePng(encodePng({ width: 3, height: 4, colourType: 6, pixels: px })).pixels.equals(px)).toBe(true);
  });
});

describe('decodePng: everything outside the allow-list is refused, each with its reason', () => {
  const bad: Array<[string, () => Buffer, RegExp]> = [
    ['signature then filler (review of 3f83acb9)', () => Buffer.concat([SIG, Buffer.alloc(51_201, 0x58)]), /chunk|CRC|IHDR/],
    ['bytes after the end of the zlib stream inside IDAT (review of d08d9442)', () =>
      png(ihdr(2, 2), chunk('IDAT', Buffer.concat([deflateSync(rows(2, 2)), Buffer.from([1, 2, 3, 4])])), IEND), /follow the end of the image data stream/],
    ['an unknown critical chunk (review of d08d9442)', () =>
      png(ihdr(16, 12), chunk('ZZZZ', Buffer.from('x')), chunk('IDAT', deflateSync(rows(16, 12))), IEND), /critical chunk ZZZZ/],
    ['a PLTE chunk in an RGB image', () => png(ihdr(16, 12), chunk('PLTE', Buffer.alloc(3)), chunk('IDAT', deflateSync(rows(16, 12))), IEND), /critical chunk PLTE/],
    ['missing rows', () => png(ihdr(16, 12), chunk('IDAT', deflateSync(rows(16, 11))), IEND), /needs/],
    ['extra rows', () => png(ihdr(16, 12), chunk('IDAT', deflateSync(rows(16, 13))), IEND), /more than|needs/],
    ['image data that is not zlib', () => png(ihdr(16, 12), chunk('IDAT', Buffer.alloc(600, 0x41)), IEND), /inflate/],
    ['a cut-off zlib stream', () => {
      const d = deflateSync(rows(16, 12));
      return png(ihdr(16, 12), chunk('IDAT', d.subarray(0, d.length - 3)), IEND);
    }, /inflate/],
    ['illegal scanline filter type', () => png(ihdr(16, 12), chunk('IDAT', deflateSync(rows(16, 12, 5))), IEND), /filter type 5/],
    ['a CRC that does not match', () => {
      const f = good();
      f[f.length - 13] ^= 0xff; // last byte of the IDAT CRC
      return f;
    }, /CRC mismatch/],
    ['bytes after IEND', () => Buffer.concat([good(), Buffer.from('trailing')]), /after IEND|truncated/],
    ['no IEND', () => png(ihdr(16, 12), chunk('IDAT', deflateSync(rows(16, 12)))), /no IEND/],
    ['no image data', () => png(ihdr(16, 12), IEND), /no image data/],
    ['IHDR not first', () => png(chunk('tEXt', Buffer.from('a\0b')), ihdr(16, 12), chunk('IDAT', deflateSync(rows(16, 12))), IEND), /IHDR is not the first/],
    ['zero width', () => png(ihdr(0, 12), chunk('IDAT', deflateSync(Buffer.alloc(12))), IEND), /outside/],
    ['wider than the limit', () => png(ihdr(MAX_PNG_SIDE + 1, 1), chunk('IDAT', deflateSync(Buffer.alloc(4))), IEND), /outside/],
    ['16-bit RGB', () => png(ihdr(16, 12, 16, 2), chunk('IDAT', deflateSync(rows(16, 12))), IEND), /only 8-bit RGB or RGBA/],
    ['greyscale', () => png(ihdr(16, 12, 8, 0), chunk('IDAT', deflateSync(rows(16, 12))), IEND), /only 8-bit RGB or RGBA/],
    ['interlaced', () => png(ihdr(16, 12, 8, 2, 1), chunk('IDAT', deflateSync(rows(16, 12))), IEND), /interlaced/],
    ['image data split by another chunk', () => {
      const data = deflateSync(rows(16, 12));
      const half = Math.floor(data.length / 2);
      return png(ihdr(16, 12), chunk('IDAT', data.subarray(0, half)), chunk('tEXt', Buffer.from('a\0b')), chunk('IDAT', data.subarray(half)), IEND);
    }, /consecutive/],
    ['a chunk longer than the file', () => good().subarray(0, 40), /past the end|truncated/],
  ];

  for (const [label, make, why] of bad) {
    it(`refuses ${label}`, () => {
      expect(() => decodePng(make())).toThrow(why);
    });
  }
});
