/**
 * The only way a generated image's bytes are accepted: decode them to pixels, then write a NEW
 * PNG from those pixels. The file Codex wrote is never passed on.
 *
 * Why (GP-820, kind "untrusted file accepted", found four times): checking an untrusted file and
 * then passing its bytes on depends on a list of checks, and each review found a defect the list
 * did not name (header-only check; trailing bytes after the zlib stream; an unknown critical
 * chunk). Here, anything the decoder does not understand is refused, and anything it ignores
 * (ancillary chunks such as text or colour profiles) is dropped, because the output is rebuilt.
 *
 * Accepted input is a narrow allow-list: 8-bit RGB or RGBA, not interlaced; only IHDR, IDAT and
 * IEND among critical chunks; every chunk inside the file with a matching CRC-32; the joined image
 * data must be ONE zlib stream that is used completely and inflates to exactly the bytes the header
 * needs. Every other form is refused with its reason.
 */
import { deflateSync, inflateSync } from 'node:zlib';

export const MAX_PNG_SIDE = 8192;

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const CHANNELS: Record<number, number> = { 2: 3, 6: 4 }; // colour type -> bytes per pixel at 8 bits

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

export type DecodedPng = { width: number; height: number; colourType: 2 | 6; pixels: Buffer };

/** Pixels of an allow-listed PNG (rows top to bottom, no filter bytes), or throws saying why. */
export function decodePng(buf: Buffer): DecodedPng {
  const fail = (why: string): never => {
    throw new Error(`Not a valid PNG image: ${why}.`);
  };
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIGNATURE)) fail('bad signature');

  let pos = 8;
  let header: { width: number; height: number; colourType: 2 | 6 } | null = null;
  let idatState: 'none' | 'open' | 'closed' = 'none';
  const idat: Buffer[] = [];
  let ended = false;

  while (pos < buf.length) {
    if (ended) fail('bytes after IEND');
    if (pos + 12 > buf.length) fail('truncated chunk');
    const length = buf.readUInt32BE(pos);
    if (length > 0x7fffffff || pos + 12 + length > buf.length) fail('chunk runs past the end of the file');
    const type = buf.toString('latin1', pos + 4, pos + 8);
    if (!/^[A-Za-z]{4}$/.test(type)) fail('bad chunk type');
    const data = buf.subarray(pos + 8, pos + 8 + length);
    if (crc32(buf.subarray(pos + 4, pos + 8 + length)) !== buf.readUInt32BE(pos + 8 + length)) {
      fail(`CRC mismatch in ${type}`);
    }
    pos += 12 + length;

    if (header === null && type !== 'IHDR') fail('IHDR is not the first chunk');
    if (type === 'IHDR') {
      if (header !== null) fail('second IHDR');
      if (length !== 13) fail('IHDR has the wrong length');
      const width = data.readUInt32BE(0);
      const height = data.readUInt32BE(4);
      const [depth, colour, compression, filter, interlace] = [data[8]!, data[9]!, data[10]!, data[11]!, data[12]!];
      if (width < 1 || height < 1 || width > MAX_PNG_SIDE || height > MAX_PNG_SIDE) {
        fail(`size ${width}x${height} is outside 1..${MAX_PNG_SIDE}`);
      }
      if (depth !== 8 || (colour !== 2 && colour !== 6)) {
        fail(`only 8-bit RGB or RGBA is accepted, not colour type ${colour} at bit depth ${depth}`);
      }
      if (compression !== 0 || filter !== 0) fail('unknown compression or filter method');
      if (interlace !== 0) fail('interlaced images are not accepted');
      header = { width, height, colourType: colour as 2 | 6 };
    } else if (type === 'IDAT') {
      if (idatState === 'closed') fail('image data is not in one consecutive run');
      idatState = 'open';
      idat.push(data);
    } else if (type === 'IEND') {
      if (length !== 0) fail('IEND has data');
      ended = true;
    } else {
      // Bit 5 of the first byte clear (upper case) marks a critical chunk: refuse any we do not
      // decode. Ancillary chunks are ignored here and dropped by the rebuild.
      if ((type.charCodeAt(0) & 0x20) === 0) fail(`critical chunk ${type} is not accepted`);
      if (idatState === 'open') idatState = 'closed';
    }
  }

  if (!header) fail('no IHDR');
  if (!ended) fail('no IEND');
  if (idat.length === 0) fail('no image data');
  const { width, height, colourType } = header!;
  const bpp = CHANNELS[colourType]!;
  const stride = width * bpp;
  const expected = height * (1 + stride);

  const stream = Buffer.concat(idat);
  let raw: Buffer;
  let used: number;
  try {
    // One byte of headroom so data longer than promised shows up as a length mismatch.
    const out = inflateSync(stream, { maxOutputLength: expected + 1, info: true }) as unknown as {
      buffer: Buffer;
      engine: { bytesWritten: number };
    };
    raw = out.buffer;
    used = out.engine.bytesWritten;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE' || e instanceof RangeError) {
      return fail(`image data holds more than the ${expected} bytes the header needs`);
    }
    return fail(`image data does not inflate (${(e as Error).message})`);
  }
  if (used !== stream.length) fail(`${stream.length - used} bytes follow the end of the image data stream`);
  if (raw.length !== expected) fail(`image data holds ${raw.length} bytes, the header needs ${expected}`);

  const pixels = Buffer.alloc(height * stride);
  for (let r = 0; r < height; r++) {
    const filter = raw[r * (1 + stride)]!;
    const src = raw.subarray(r * (1 + stride) + 1, (r + 1) * (1 + stride));
    const row = pixels.subarray(r * stride, (r + 1) * stride);
    const up = r > 0 ? pixels.subarray((r - 1) * stride, r * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? row[i - bpp]! : 0;
      const b = up ? up[i]! : 0;
      const c = up && i >= bpp ? up[i - bpp]! : 0;
      let predictor: number;
      switch (filter) {
        case 0: predictor = 0; break;
        case 1: predictor = a; break;
        case 2: predictor = b; break;
        case 3: predictor = (a + b) >> 1; break;
        case 4: {
          const p = a + b - c;
          const pa = Math.abs(p - a);
          const pb = Math.abs(p - b);
          const pc = Math.abs(p - c);
          predictor = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
          break;
        }
        default:
          return fail(`scanline filter type ${filter} is not 0..4`);
      }
      row[i] = (src[i]! + predictor) & 0xff;
    }
  }
  return { width, height, colourType, pixels };
}

/** A fresh PNG holding exactly these pixels: IHDR, one IDAT, IEND, nothing else. */
export function encodePng({ width, height, colourType, pixels }: DecodedPng): Buffer {
  const stride = width * CHANNELS[colourType]!;
  const raw = Buffer.alloc(height * (1 + stride)); // filter byte 0 on every row
  for (let r = 0; r < height; r++) pixels.copy(raw, r * (1 + stride) + 1, r * stride, (r + 1) * stride);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, colourType, 0, 0, 0], 8);
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Decode, then rebuild: the bytes returned were written here, never copied from the input. */
export function canonicalPng(buf: Buffer): { buffer: Buffer; width: number; height: number } {
  const decoded = decodePng(buf);
  return { buffer: encodePng(decoded), width: decoded.width, height: decoded.height };
}
