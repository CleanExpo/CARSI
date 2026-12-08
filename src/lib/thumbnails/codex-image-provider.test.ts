import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';

// readdir passes through to the real one. One test changes only the ORDER it lists files in,
// so the second-file test does not depend on the file system's listing order (review of 6ab01782).
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  return { ...real, readdir: vi.fn(real.readdir) };
});

import {
  MIN_IMAGE_BYTES,
  assertChatGptLogin,
  buildCodexEnv,
  generateImageViaCodex,
  spawnBounded,
  validateGeneratedImage,
  type CodexRunner,
} from './codex-image-provider';
import { decodePng } from './png-canonical';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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

/** A real RGB PNG of at least `minBytes`: noise pixels (fixed seed) so deflate cannot shrink it. */
function realPng(minBytes: number): Buffer {
  const width = 128;
  const height = Math.ceil(minBytes / (width * 3)) + 1;
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const raw = Buffer.alloc(height * (1 + width * 3));
  let seed = 20261207;
  for (let i = 0; i < raw.length; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; // imul: a plain * loses bits past 2^53
    raw[i] = i % (1 + width * 3) === 0 ? 0 : seed >>> 24;
  }
  return Buffer.concat([
    PNG_HEADER,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** The old fixture shape: a PNG signature and filler. Not an image; must be refused. */
/** The same PNG with one tEXt chunk inserted after IHDR. */
function withTextChunk(png: Buffer, key: string, value: string): Buffer {
  const ihdrEnd = 8 + 12 + 13;
  return Buffer.concat([png.subarray(0, ihdrEnd), chunk('tEXt', Buffer.from(`${key}\0${value}`, 'latin1')), png.subarray(ihdrEnd)]);
}

const signatureAndFiller = (bytes: number) => Buffer.concat([PNG_HEADER, Buffer.alloc(bytes - 8, 0x58)]);
const pngOfSize = realPng;
const ok = (extra = {}) => ({ code: 0, stdout: '', stderr: '', timedOut: false, ...extra });

/** Mock runner: `exec` writes whatever files the scenario wants into the cwd it was given. */
const execRunner =
  (write: (cwd: string) => void, result = ok()): CodexRunner =>
  async (args, { cwd }) => {
    if (args[0] === 'exec') write(cwd);
    return result;
  };

describe('assertChatGptLogin', () => {
  it('accepts a ChatGPT sign-in', async () => {
    const run: CodexRunner = async () => ok({ stdout: 'Logged in using ChatGPT\n' });
    await expect(assertChatGptLogin(run)).resolves.toBeUndefined();
  });

  it('is an exact allow-list: only the one known line passes, everything else refuses', async () => {
    const bad: Array<[string, { stdout?: string; stderr?: string }]> = [
      ['negated second line', { stdout: 'Logged in using API key\nNot logged in using ChatGPT' }],
      ['API key line, then a ChatGPT mention', { stdout: 'Logged in using API key\nLogged in using ChatGPT' }],
      ['extra line after the real line', { stdout: 'Logged in using ChatGPT\nAlso logged in using API key' }],
      ['real line on stdout plus a stderr line', { stdout: 'Logged in using ChatGPT', stderr: 'warning: something' }],
      ['negation containing the phrase', { stdout: 'Not logged in using ChatGPT' }],
      ['empty output', { stdout: '', stderr: '' }],
      ['whitespace only', { stdout: ' \n\n ' }],
      ['unknown status text', { stdout: 'Authenticated via ChatGPT (workspace)' }],
      ['phrase embedded in a longer line', { stdout: 'Logged in using ChatGPT with an API key override' }],
    ];
    for (const [label, out] of bad) {
      const run: CodexRunner = async () => ok(out);
      await expect(assertChatGptLogin(run), label).rejects.toThrow(/ChatGPT/);
    }
  });

  it('accepts the real line with surrounding whitespace and CRLF', async () => {
    for (const stdout of ['Logged in using ChatGPT', 'Logged in using ChatGPT\n', '  Logged in using ChatGPT \r\n']) {
      await expect(assertChatGptLogin(async () => ok({ stdout }))).resolves.toBeUndefined();
    }
  });

  it('refuses an API-key sign-in (never falls back to a key)', async () => {
    const run: CodexRunner = async () => ok({ stdout: 'Logged in using an API key\n' });
    await expect(assertChatGptLogin(run)).rejects.toThrow(/ChatGPT/);
  });

  it('refuses when not logged in (non-zero exit)', async () => {
    const run: CodexRunner = async () => ok({ code: 1, stderr: 'Not logged in' });
    await expect(assertChatGptLogin(run)).rejects.toThrow(/ChatGPT/);
  });

  it('passes the login status as an argument array, never a shell string', async () => {
    const seen: string[][] = [];
    const run: CodexRunner = async (args) => {
      seen.push(args);
      return ok({ stdout: 'Logged in using ChatGPT' });
    };
    await assertChatGptLogin(run);
    expect(seen).toEqual([['login', 'status']]);
  });
});

describe('generateImageViaCodex', () => {
  it('returns the single PNG codex produced', async () => {
    const image = pngOfSize(MIN_IMAGE_BYTES + 10);
    const result = await generateImageViaCodex('a calm blue background', {
      run: execRunner((cwd) => writeFileSync(join(cwd, 'thumbnail.png'), image)),
    });
    expect(result.mime).toBe('image/png');
    // rebuilt bytes, same picture
    expect(decodePng(result.buffer).pixels.equals(decodePng(image).pixels)).toBe(true);
  });

  it('passes the prompt as ONE argument inside an argv array, with a per-image cwd', async () => {
    const calls: { args: string[]; cwd: string }[] = [];
    const run: CodexRunner = async (args, { cwd }) => {
      calls.push({ args, cwd });
      writeFileSync(join(cwd, 'thumbnail.png'), pngOfSize(MIN_IMAGE_BYTES + 1));
      return ok();
    };
    const prompt = 'quote " and $(rm -rf /) ; & stay literal';
    await generateImageViaCodex(prompt, { run });
    await generateImageViaCodex(prompt, { run });
    expect(calls[0]!.args.slice(0, 4)).toEqual([
      'exec',
      '--skip-git-repo-check',
      '--sandbox',
      'workspace-write',
    ]);
    expect(calls[0]!.args).toHaveLength(5);
    expect(calls[0]!.args[4]).toContain(prompt);
    expect(calls[0]!.cwd).not.toBe(calls[1]!.cwd);
  });

  it('fails clearly on a non-zero exit even if a file exists', async () => {
    await expect(
      generateImageViaCodex('p', {
        run: execRunner(
          (cwd) => writeFileSync(join(cwd, 'thumbnail.png'), pngOfSize(MIN_IMAGE_BYTES + 1)),
          ok({ code: 2, stderr: 'boom' })
        ),
      })
    ).rejects.toThrow(/exit code 2/);
  });

  it('fails clearly on timeout', async () => {
    await expect(
      generateImageViaCodex('p', {
        run: execRunner(() => undefined, ok({ code: null, timedOut: true })),
      })
    ).rejects.toThrow(/timed out/);
  });

  it('fails when codex printed success but produced no file', async () => {
    await expect(
      generateImageViaCodex('p', {
        run: execRunner(() => undefined, ok({ stdout: 'thumbnail.png 2256860 bytes' })),
      })
    ).rejects.toThrow(/no image file/);
  });

  it('fails when the file is tiny', async () => {
    await expect(
      generateImageViaCodex('p', {
        run: execRunner((cwd) => writeFileSync(join(cwd, 'thumbnail.png'), pngOfSize(1000))),
      })
    ).rejects.toThrow(/too small/);
  });

  it('fails when more than one image appears', async () => {
    await expect(
      generateImageViaCodex('p', {
        run: execRunner((cwd) => {
          writeFileSync(join(cwd, 'a.png'), pngOfSize(MIN_IMAGE_BYTES + 1));
          writeFileSync(join(cwd, 'b.png'), pngOfSize(MIN_IMAGE_BYTES + 1));
        }),
      })
    ).rejects.toThrow(/Expected only thumbnail.png/);
  });

  // The extra file is named to sort before and after thumbnail.png (review of d08d9442, P1).
  it.each(['a-other.webp', 'z-other.webp'])(
    'fails when a second file of another type (%s) sits beside the PNG',
    async (extra) => {
      await expect(
        generateImageViaCodex('p', {
          run: execRunner((cwd) => {
            writeFileSync(join(cwd, 'thumbnail.png'), pngOfSize(MIN_IMAGE_BYTES + 1));
            writeFileSync(join(cwd, extra), Buffer.from('RIFF0000WEBP'));
          }),
        })
      ).rejects.toThrow(/Expected only thumbnail.png/);
    }
  );

  // Only the count check can refuse this folder: the listing puts thumbnail.png first, so the
  // name check passes. Removing `entries.length !== 1` must turn this red (review of 6ab01782, P0).
  it('fails on a second file even when the folder lists thumbnail.png first', async () => {
    const real = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
    const dir = mkdtempSync(join(tmpdir(), 'codex-order-'));
    try {
      writeFileSync(join(dir, 'thumbnail.png'), pngOfSize(MIN_IMAGE_BYTES + 1));
      writeFileSync(join(dir, 'other.webp'), Buffer.from('RIFF0000WEBP'));
      vi.mocked(readdir).mockImplementation((async (path: string) => {
        const names = (await real.readdir(path)) as string[];
        return [...names].sort((x, y) => (x === 'thumbnail.png' ? -1 : y === 'thumbnail.png' ? 1 : 0));
      }) as unknown as typeof readdir);
      await expect(validateGeneratedImage(dir)).rejects.toThrow(/Expected only thumbnail.png/);
      expect(vi.mocked(readdir)).toHaveBeenCalled();
    } finally {
      vi.mocked(readdir).mockImplementation(real.readdir);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails when the one image has another name than the one Codex was told to use', async () => {
    await expect(
      generateImageViaCodex('p', {
        run: execRunner((cwd) => writeFileSync(join(cwd, 'image.png'), pngOfSize(MIN_IMAGE_BYTES + 1))),
      })
    ).rejects.toThrow(/Expected only thumbnail.png/);
  });

  it('returns new bytes, never the file Codex wrote: an ancillary text chunk is dropped', async () => {
    const original = withTextChunk(pngOfSize(MIN_IMAGE_BYTES + 1), 'Comment', 'carried along?');
    const out = await generateImageViaCodex('p', {
      run: execRunner((cwd) => writeFileSync(join(cwd, 'thumbnail.png'), original)),
    });
    expect(out.buffer.equals(original)).toBe(false);
    expect(out.buffer.includes(Buffer.from('carried along?'))).toBe(false);
  });

  it('fails when the file is not really an image (bad header)', async () => {
    await expect(
      generateImageViaCodex('p', {
        run: execRunner((cwd) =>
          writeFileSync(join(cwd, 'thumbnail.png'), Buffer.alloc(MIN_IMAGE_BYTES + 1, 7))
        ),
      })
    ).rejects.toThrow(/not a valid/i);
  });

  it('fails when a PNG signature is followed by filler (review of 3f83acb9, P1)', async () => {
    await expect(
      generateImageViaCodex('p', {
        run: execRunner((cwd) =>
          writeFileSync(join(cwd, 'thumbnail.png'), signatureAndFiller(MIN_IMAGE_BYTES + 9))
        ),
      })
    ).rejects.toThrow(/not a valid PNG/i);
  });

  it('fails when a real PNG lost its last rows (truncated image data)', async () => {
    const whole = realPng(MIN_IMAGE_BYTES + 5000);
    const cut = Buffer.concat([whole.subarray(0, whole.length - 2000), whole.subarray(whole.length - 12)]);
    await expect(
      generateImageViaCodex('p', {
        run: execRunner((cwd) => writeFileSync(join(cwd, 'thumbnail.png'), cut)),
      })
    ).rejects.toThrow(/not a valid PNG/i);
  });

  it('accepts only PNG: a WEBP file alone is no image', async () => {
    const riff = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(MIN_IMAGE_BYTES)]);
    await expect(
      generateImageViaCodex('p', {
        run: execRunner((cwd) => writeFileSync(join(cwd, 'thumbnail.webp'), riff)),
      })
    ).rejects.toThrow(/Expected only thumbnail.png/);
  });

  it('removes its temp folder after success and after failure', async () => {
    const before = new Set(readdirSync(tmpdir()).filter((n) => n.startsWith('carsi-thumb-')));
    await generateImageViaCodex('p', {
      run: execRunner((cwd) => writeFileSync(join(cwd, 'thumbnail.png'), pngOfSize(MIN_IMAGE_BYTES + 1))),
    });
    await generateImageViaCodex('p', { run: execRunner(() => undefined) }).catch(() => undefined);
    const after = readdirSync(tmpdir()).filter(
      (n) => n.startsWith('carsi-thumb-') && !before.has(n)
    );
    expect(after).toEqual([]);
  });
});

describe('buildCodexEnv (allow-list built from scratch: no API key can reach codex)', () => {
  const poisoned = {
    PATH: '/bin',
    HOME: '/home/u',
    CODEX_HOME: '/home/u/.codex',
    TEMP: '/tmp',
    OPENAI_API_KEY: 'sk-test-not-real',
    CODEX_API_KEY: 'test-not-real',
    OPENAI_BASE_URL: 'https://example.invalid',
    ANTHROPIC_API_KEY: 'test-not-real',
    SOME_FUTURE_VENDOR_KEY: 'test-not-real',
  };
  it('keeps only allow-listed variables', () => {
    const env = buildCodexEnv(poisoned);
    expect(Object.keys(env).sort()).toEqual(['CODEX_HOME', 'HOME', 'PATH', 'TEMP']);
  });
  it('matches names case-insensitively (Windows spells it Path / SystemRoot)', () => {
    const env = buildCodexEnv({ Path: 'C:\\x', SYSTEMROOT: 'C:\\Windows', OpenAI_Api_Key: 'k' });
    expect(Object.keys(env).sort()).toEqual(['Path', 'SYSTEMROOT']);
  });
  it('really reaches the child: a spawned process sees no API key variable', async () => {
    process.env.OPENAI_API_KEY = 'sk-test-not-real';
    process.env.CODEX_API_KEY = 'test-not-real';
    try {
      const res = await spawnBounded(
        process.execPath,
        ['-e', 'console.log(Object.keys(process.env).filter(k=>/KEY|TOKEN|SECRET/i.test(k)).join(","))'],
        { cwd: tmpdir(), timeoutMs: 20_000, env: buildCodexEnv(process.env) }
      );
      expect(res.code).toBe(0);
      expect(res.stdout.trim()).toBe('');
    } finally {
      delete process.env.OPENAI_API_KEY;
      delete process.env.CODEX_API_KEY;
    }
  });
});

describe('spawnBounded (timeout is enforced even if the child ignores SIGTERM)', () => {
  it('settles at the deadline plus grace and kills a child that ignores SIGTERM', async () => {
    const started = Date.now();
    const res = await spawnBounded(
      process.execPath,
      [
        '-e',
        "process.on('SIGTERM',()=>{});console.log(process.pid);setInterval(()=>{},1000)",
      ],
      { cwd: tmpdir(), timeoutMs: 700, graceMs: 300, env: buildCodexEnv(process.env) }
    );
    expect(res.timedOut).toBe(true);
    expect(Date.now() - started).toBeLessThan(8_000);
    const pid = Number(res.stdout.trim().split(/\s+/)[0]);
    expect(Number.isInteger(pid) && pid > 0).toBe(true);
    await new Promise((r) => setTimeout(r, 500));
    expect(() => process.kill(pid, 0)).toThrow();
  }, 20_000);

  it('kills a SIGTERM-ignoring DESCENDANT even when the parent exits on SIGTERM', async () => {
    // Parent exits as soon as it is told to stop; its child ignores SIGTERM and has no stdio.
    const parent = `
      const { spawn } = require('node:child_process');
      const d = spawn(process.execPath, ['-e', "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"], { stdio: 'ignore' });
      console.log(d.pid);
      process.on('SIGTERM', () => process.exit(0));
      setInterval(() => {}, 1000);
    `;
    const res = await spawnBounded(process.execPath, ['-e', parent], {
      cwd: tmpdir(),
      timeoutMs: 1500,
      graceMs: 400,
      env: buildCodexEnv(process.env),
    });
    expect(res.timedOut).toBe(true);
    const descendant = Number(res.stdout.trim().split(/\s+/)[0]);
    expect(Number.isInteger(descendant) && descendant > 0).toBe(true);
    // The tree must be dead by the time spawnBounded returned (small allowance for the OS reaping).
    await new Promise((r) => setTimeout(r, 300));
    let alive = true;
    try {
      process.kill(descendant, 0);
    } catch {
      alive = false;
    }
    if (alive) process.kill(descendant, 'SIGKILL'); // never leave a stray process behind
    expect(alive).toBe(false);
  }, 30_000);

  it('generateImageViaCodex rejects with a timeout error and cleans up', async () => {
    const run: CodexRunner = (args, o) =>
      spawnBounded(
        process.execPath,
        ['-e', "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"],
        { ...o, graceMs: 200, env: buildCodexEnv(process.env) }
      );
    await expect(generateImageViaCodex('p', { run, timeoutMs: 500 })).rejects.toThrow(/timed out/);
  }, 20_000);
});

describe('validateGeneratedImage (one owner for "is this file trustworthy")', () => {
  const makeDir = () => mkdtempSync(join(tmpdir(), 'carsi-validate-'));

  it('accepts a regular in-folder PNG', async () => {
    const dir = makeDir();
    writeFileSync(join(dir, 'thumbnail.png'), pngOfSize(MIN_IMAGE_BYTES + 1));
    const res = await validateGeneratedImage(dir);
    expect(res.mime).toBe('image/png');
    rmSync(dir, { recursive: true, force: true });
  });

  it('refuses a symlink even when its target is a valid image', async () => {
    const outside = makeDir();
    const target = join(outside, 'secret.png');
    writeFileSync(target, pngOfSize(MIN_IMAGE_BYTES + 1));
    const dir = makeDir();
    try {
      symlinkSync(target, join(dir, 'thumbnail.png'), 'file');
    } catch (e) {
      // Windows without symlink privilege: the hardlink test below covers the same class.
      rmSync(dir, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
      throw new Error(`cannot create a symlink on this machine, test is NOT proven: ${(e as Error).message}`);
    }
    await expect(validateGeneratedImage(dir)).rejects.toThrow(/symlink|regular/);
    rmSync(dir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  it('refuses a hardlink to a file outside the folder', async () => {
    const outside = makeDir();
    const target = join(outside, 'secret.png');
    writeFileSync(target, pngOfSize(MIN_IMAGE_BYTES + 1));
    const dir = makeDir();
    linkSync(target, join(dir, 'thumbnail.png'));
    await expect(validateGeneratedImage(dir)).rejects.toThrow(/hard ?link|regular/);
    rmSync(dir, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  });

  it('refuses a directory named like an image', async () => {
    const dir = makeDir();
    mkdirSync(join(dir, 'thumbnail.png'));
    await expect(validateGeneratedImage(dir)).rejects.toThrow(/regular/);
    rmSync(dir, { recursive: true, force: true });
  });
});
