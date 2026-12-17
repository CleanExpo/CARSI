/**
 * Course-thumbnail image provider: the official OpenAI Codex CLI, signed in with ChatGPT.
 *
 * CARSI has no API credits; image generation runs on the ChatGPT Pro subscription through
 * `codex exec` and its built-in image-generation tool. One owner per rule:
 *   - ENVIRONMENT: `buildCodexEnv` builds the child's environment from scratch from an
 *     allow-list. No API-key variable (OPENAI_*, CODEX_API_KEY, or any future one) can reach
 *     codex, so it can only use the stored ChatGPT login. Used for BOTH `login status`
 *     and `exec` because both go through `runCodex`.
 *   - PROCESS: `spawnBounded` spawns an argument array with no shell, and enforces the
 *     timeout: SIGTERM, then a hard kill of the whole process tree after a grace period,
 *     and the promise settles at that deadline whether or not the child ever closes.
 *   - OUTPUT: `validateGeneratedImage` is the only place a file is accepted: the folder
 *     holds exactly one entry, named thumbnail.png; lstat regular file (no symlink, no
 *     hardlink, no directory), real path inside the temp folder, same inode when opened,
 *     size. Then `canonicalPng` decodes it (8-bit RGB/RGBA only) and writes a NEW PNG from
 *     the pixels: the bytes Codex wrote are never passed on.
 *   - The text Codex prints is never trusted, and the tool does not report a model id.
 *
 * Runs only on a machine signed in to ChatGPT (DR4 or the Mini), never in GitHub Actions.
 */
import { spawn, spawnSync, type ChildProcess, type SpawnOptions } from 'node:child_process';
import { lstat, mkdtemp, open, readdir, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';

import { canonicalPng } from './png-canonical';

export const MIN_IMAGE_BYTES = 50 * 1024;
export const CODEX_TIMEOUT_MS = 10 * 60 * 1000;
export const KILL_GRACE_MS = 5_000;
const OUTPUT_NAME = 'thumbnail.png';

export type CodexRunResult = {
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
};
export type CodexRunner = (
  args: string[],
  opts: { cwd: string; timeoutMs: number }
) => Promise<CodexRunResult>;

// ---------------------------------------------------------------- environment

/**
 * Variables codex needs to run and find its stored ChatGPT login. Matched case-insensitively
 * (Windows spells them Path, SystemRoot). Everything else is dropped, on purpose: this is an
 * allow-list, so a new API-key variable name cannot leak through.
 */
const ENV_ALLOW = new Set(
  [
    'PATH', 'PATHEXT', 'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA',
    'CODEX_HOME', 'TEMP', 'TMP', 'TMPDIR', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC',
    'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMW6432', 'USERNAME', 'USER', 'LOGNAME', 'SHELL',
    'LANG', 'LC_ALL', 'TERM', 'OS', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE',
    'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'SSL_CERT_FILE',
  ].map((n) => n.toUpperCase())
);

export function buildCodexEnv(
  base: Record<string, string | undefined> = process.env
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(base)) {
    if (value !== undefined && ENV_ALLOW.has(name.toUpperCase())) env[name] = value;
  }
  return env;
}

// -------------------------------------------------------------------- process

function killTree(pid: number | undefined, signal: NodeJS.Signals): void {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } else {
      process.kill(-pid, signal); // whole process group (child is spawned detached)
    }
  } catch {
    try {
      process.kill(pid, signal);
    } catch {
      /* already gone */
    }
  }
}

export function spawnBounded(
  command: string,
  args: string[],
  opts: {
    cwd: string;
    timeoutMs: number;
    env: Record<string, string>;
    graceMs?: number;
  }
): Promise<CodexRunResult> {
  const graceMs = opts.graceMs ?? KILL_GRACE_MS;
  return new Promise((resolve, reject) => {
    const spawnOptions: SpawnOptions = {
      cwd: opts.cwd,
      env: opts.env as NodeJS.ProcessEnv,
      shell: false,
      windowsHide: true,
      detached: process.platform !== 'win32',
    };
    const child: ChildProcess = spawn(command, args, spawnOptions);
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    let closedCode: number | null = null;
    const timers: NodeJS.Timeout[] = [];

    const settle = (code: number | null) => {
      if (settled) return;
      settled = true;
      timers.forEach(clearTimeout);
      child.stdout?.destroy();
      child.stderr?.destroy();
      resolve({ code, stdout, stderr, timedOut });
    };

    timers.push(
      setTimeout(() => {
        timedOut = true;
        killTree(child.pid, 'SIGTERM');
        // The whole-tree kill ALWAYS runs after the grace period, even if the parent has
        // already exited (a SIGTERM-ignoring descendant outlives it). We settle only after
        // that kill has been issued, and regardless of whether any pipe ever closes.
        timers.push(
          setTimeout(() => {
            killTree(child.pid, 'SIGKILL');
            settle(closedCode);
          }, graceMs)
        );
      }, opts.timeoutMs)
    );

    child.stdout?.on('data', (d: Buffer) => (stdout += d.toString()));
    child.stderr?.on('data', (d: Buffer) => (stderr += d.toString()));
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      timers.forEach(clearTimeout);
      reject(new Error(`Could not start ${command} (is it installed and on PATH?): ${err.message}`));
    });
    child.stdin?.end(); // stdin unused; never let codex wait for input
    child.on('close', (code) => {
      closedCode = code;
      // After a timeout the escalation timer owns settlement, so the tree kill cannot be skipped.
      if (!timedOut) settle(code);
    });
  });
}

/** The real runner: official `codex` binary, allow-listed environment, bounded lifetime. */
export const runCodex: CodexRunner = (args, { cwd, timeoutMs }) =>
  spawnBounded('codex', args, { cwd, timeoutMs, env: buildCodexEnv() });

/** The one status line that positively identifies a ChatGPT sign-in. Nothing else is accepted. */
export const CHATGPT_STATUS_LINE = 'Logged in using ChatGPT';

/**
 * Refuse to start unless Codex is signed in with ChatGPT (never an API key). This is an
 * allow-list parse, not a search: the whole status output (stdout and stderr) must be exactly
 * one non-empty line equal to the known ChatGPT line. Extra lines, negations, API-key text,
 * empty output and unknown wording all refuse, so a contradictory status can never pass.
 */
export async function assertChatGptLogin(run: CodexRunner = runCodex): Promise<void> {
  const res = await run(['login', 'status'], { cwd: tmpdir(), timeoutMs: 60_000 });
  const lines = `${res.stdout}\n${res.stderr}`
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (res.code !== 0 || lines.length !== 1 || lines[0] !== CHATGPT_STATUS_LINE) {
    throw new Error(
      'Codex is not signed in with ChatGPT (`codex login status` must say "Logged in using ChatGPT"). ' +
        'Sign in with `codex login` on this machine. Thumbnails never use an API key.'
    );
  }
}

// --------------------------------------------------------------------- output

export type GeneratedImage = { buffer: Buffer; mime: 'image/png'; bytes: number; width: number; height: number };

/** The single place a generated file is accepted. */
export async function validateGeneratedImage(dir: string): Promise<GeneratedImage> {
  // Inventory, not a filter: the folder is ours and Codex is told to write one file, OUTPUT_NAME.
  // Anything else in it (a second image of any type, any other file) refuses the run.
  const entries = await readdir(dir);
  if (entries.length === 0) {
    throw new Error('codex exec exited 0 but no image file exists in its folder (printed text is not proof).');
  }
  if (entries.length !== 1 || entries[0] !== OUTPUT_NAME) {
    throw new Error(`Expected only ${OUTPUT_NAME} in the image folder, found: ${entries.join(', ')}.`);
  }
  const file = join(dir, OUTPUT_NAME);

  const info = await lstat(file);
  if (info.isSymbolicLink()) throw new Error('Image is a symlink, refused (must be a regular file created in the temp folder).');
  if (!info.isFile()) throw new Error('Image is not a regular file, refused.');
  if (info.nlink > 1) throw new Error('Image is a hard link (link count > 1), refused.');

  const realDir = await realpath(dir);
  const realFile = await realpath(file);
  if (!realFile.startsWith(realDir + sep)) {
    throw new Error('Image resolves outside its temp folder, refused.');
  }

  const handle = await open(file, 'r');
  try {
    const opened = await handle.stat();
    if (!opened.isFile() || opened.size !== info.size || (info.ino !== 0 && opened.ino !== info.ino)) {
      throw new Error('Image changed between checks (not the file that was inspected), refused.');
    }
    if (opened.size <= MIN_IMAGE_BYTES) {
      throw new Error(`Image file is too small (${opened.size} bytes, need more than ${MIN_IMAGE_BYTES}).`);
    }
    // The returned bytes are rebuilt from decoded pixels; the file's own bytes go no further.
    const { buffer, width, height } = canonicalPng(await handle.readFile());
    return { buffer, mime: 'image/png', bytes: buffer.length, width, height };
  } finally {
    await handle.close();
  }
}

export async function generateImageViaCodex(
  prompt: string,
  opts: { run?: CodexRunner; timeoutMs?: number } = {}
): Promise<GeneratedImage> {
  const run = opts.run ?? runCodex;
  const timeoutMs = opts.timeoutMs ?? CODEX_TIMEOUT_MS;
  const dir = await mkdtemp(join(tmpdir(), 'carsi-thumb-'));
  try {
    const instruction =
      `Use your image generation tool to create ONE image: ${prompt} ` +
      `Save the image file into the current folder as ${OUTPUT_NAME}. ` +
      'Then print the file name and its size in bytes.';
    const res = await run(['exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', instruction], {
      cwd: dir,
      timeoutMs,
    });
    if (res.timedOut) throw new Error(`codex exec timed out after ${Math.round(timeoutMs / 1000)}s.`);
    if (res.code !== 0) {
      throw new Error(`codex exec failed with exit code ${res.code}: ${res.stderr.trim().slice(-300)}`);
    }
    return await validateGeneratedImage(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
