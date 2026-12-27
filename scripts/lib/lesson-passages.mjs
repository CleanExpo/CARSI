/**
 * Reads the lesson passages out of a db/ops/write correction file, and finds passages in two files
 * that touch the same words of the same lesson. The file that runs second would stop on those.
 */
const PASSAGE =
  /\(\s*'([A-Z]\d+)'\s*,\s*'([a-z0-9-]+)'\s*,\s*'([0-9a-f-]{36})'\s*::\s*uuid\s*,\s*\$t\$([\s\S]*?)\$t\$\s*,\s*\$t\$([\s\S]*?)\$t\$\s*\)/g;

/** Throws rather than leave out a row it cannot read. */
export function lessonPassages(sql) {
  const end = sql.indexOf(') AS v(ref, slug, module_id, old_text, new_text)');
  const start = sql.lastIndexOf('SELECT * FROM (VALUES', end);
  if (end < 0 || start < 0) throw new Error('No lesson passage list found.');
  const list = sql.slice(start + 'SELECT * FROM (VALUES'.length, end);
  const rows = [...list.matchAll(PASSAGE)].map(([, ref, slug, module, from, to]) => ({
    ref,
    slug,
    module,
    from,
    to,
  }));
  // Only commas and space may be left once every row is taken out.
  const unread = list.replace(PASSAGE, '').replace(/[\s,]/g, '');
  if (unread || !rows.length)
    throw new Error(`Could not read part of the passage list: ${unread.slice(0, 80)}`);
  return rows;
}

/** The longest end of `a` that is also the start of `b`. */
const join = (a, b) => {
  for (let n = Math.min(a.length, b.length) - 1; n > 0; n -= 1)
    if (a.endsWith(b.slice(0, n))) return n;
  return 0;
};

/**
 * True when two passages could be the same words of one lesson: equal, one inside the other, or one
 * running into the other. Shared edges under `least` characters are ordinary letters and full stops.
 */
export function passagesClash(a, b, least = 4) {
  if (a.module !== b.module) return false;
  return (
    a.from.includes(b.from) ||
    b.from.includes(a.from) ||
    join(a.from, b.from) >= least ||
    join(b.from, a.from) >= least
  );
}
