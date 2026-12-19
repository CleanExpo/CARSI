/**
 * Run guards for scripts/generate-course-thumbnails.ts. One owner per rule, so the script
 * calls these and never re-implements them:
 *   - slug shape + uniqueness (applied to every queue, before any image is generated),
 *   - the only function that turns a slug into a write path, confined to the out-dir,
 *   - --limit / env count parsing,
 *   - the exit code for a run (any failed image is non-zero, in every mode).
 */
import { isAbsolute, relative, resolve, sep } from 'node:path';

/** Catalogue slug format. No dots, slashes, backslashes, spaces, control chars or capitals. */
export const SLUG_RE = /^[a-z0-9-]+$/;
export const MAX_SLUG_LENGTH = 120;
export const LIMIT_MAX = 25;

export function isSafeSlug(slug: unknown): slug is string {
  return typeof slug === 'string' && slug.length <= MAX_SLUG_LENGTH && SLUG_RE.test(slug);
}

/** Refuse unsafe or duplicate slugs. Call on the whole queue BEFORE generating anything. */
export function assertSafeSlugs(briefs: ReadonlyArray<{ slug: string }>): void {
  const seen = new Set<string>();
  for (const { slug } of briefs) {
    if (!isSafeSlug(slug)) {
      throw new Error(
        `Unsafe brief slug ${JSON.stringify(slug)}: slugs must match ${SLUG_RE} (max ${MAX_SLUG_LENGTH} chars).`
      );
    }
    if (seen.has(slug)) throw new Error(`Duplicate brief slug "${slug}": slugs must be unique.`);
    seen.add(slug);
  }
}

declare const validatedBrand: unique symbol;
/** A brief set that has passed `validateBriefSet`. Only this type can reach `selectQueue`. */
export type ValidatedBriefs<T> = ReadonlyArray<T> & { readonly [validatedBrand]: true };

/**
 * Validate the WHOLE loaded brief set, before any filter, done-skip, limit or slice can drop an
 * entry. This is the only way to obtain a `ValidatedBriefs`, and `selectQueue` accepts nothing
 * else, so a filter can never see an unvalidated brief. Call it where the briefs are loaded.
 */
export function validateBriefSet<T extends { slug: string }>(briefs: ReadonlyArray<T>): ValidatedBriefs<T> {
  assertSafeSlugs(briefs);
  return briefs as ValidatedBriefs<T>;
}

/** Work-list selection. Operates only on an already-validated set. */
export function selectQueue<T extends { slug: string }>(
  briefs: ValidatedBriefs<T>,
  opts: {
    onlySlug: string | undefined;
    done: ReadonlySet<string>;
    force: boolean;
    noUpload: boolean;
    limit: number;
    isComplete: (b: T) => boolean;
  }
): { queue: T[]; incomplete: T[] } {
  const selected = briefs.filter((b) => (opts.onlySlug ? b.slug === opts.onlySlug : true));
  const incomplete = selected.filter((b) => !opts.isComplete(b));
  let queue = selected.filter(opts.isComplete);
  if (!opts.force && !opts.noUpload) queue = queue.filter((b) => !opts.done.has(b.slug));
  if (queue.length > opts.limit) queue = queue.slice(0, opts.limit);
  return { queue, incomplete };
}

/** `--limit` must be a whole number 1..25. Undefined means no limit. */
export function parseLimit(raw: string | undefined): number {
  if (raw === undefined) return Infinity;
  if (!/^[0-9]{1,3}$/.test(raw)) {
    throw new Error(`--limit must be a whole number from 1 to ${LIMIT_MAX} (got ${JSON.stringify(raw)}).`);
  }
  const n = Number(raw);
  if (n < 1 || n > LIMIT_MAX) {
    throw new Error(`--limit must be a whole number from 1 to ${LIMIT_MAX} (got ${JSON.stringify(raw)}).`);
  }
  return n;
}

/** Strict positive integer from an env var. NaN must never silently disable a cap. */
export function parsePositiveIntEnv(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined) return fallback;
  if (!/^[0-9]{1,6}$/.test(raw) || Number(raw) < 1) {
    throw new Error(`${name} must be a positive whole number (got ${JSON.stringify(raw)}).`);
  }
  return Number(raw);
}

/** 0 only when every requested image succeeded. */
export function exitCodeFor(succeeded: number, requested: number): 0 | 1 {
  return succeeded === requested ? 0 : 1;
}

/** The only place a slug becomes a write path. Confined to outDir, one path per slug. */
export class PreviewPathRegistry {
  private readonly root: string;
  private readonly used = new Set<string>();

  constructor(outDir: string) {
    this.root = resolve(outDir);
  }

  pathFor(slug: string, ext: 'png' | 'webp'): string {
    if (!isSafeSlug(slug)) throw new Error(`Unsafe slug ${JSON.stringify(slug)} refused as an output name.`);
    if (this.used.has(slug)) throw new Error(`Duplicate output for slug "${slug}".`);
    const target = resolve(this.root, `${slug}.${ext}`);
    const rel = relative(this.root, target);
    if (rel === '' || rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel)) {
      throw new Error(`Output path for "${slug}" would fall outside the output folder.`);
    }
    this.used.add(slug);
    return target;
  }
}
