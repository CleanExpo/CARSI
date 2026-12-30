/**
 * Stops the old course seed scripts from writing to any database that is not on this computer.
 *
 * Those scripts hold lesson text from before the 2026 safety corrections. On the live database
 * they would delete a course, its corrected lessons and its learners' progress, and publish the
 * old text again without review. The live site is changed through scripts/import-course-safe.ts,
 * a reviewed db/ops file or the admin instead.
 */
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Why this address is not a local database, or null when it is one. */
export function notLocalReason(databaseUrl) {
  let url;
  try {
    url = new URL(String(databaseUrl ?? '').trim());
  } catch {
    return 'DATABASE_URL is missing or is not an address';
  }
  if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
    return 'DATABASE_URL is not a Postgres address';
  }
  // Postgres lets ?host= or ?hostaddr= replace the host in the address.
  for (const key of url.searchParams.keys()) {
    if (['host', 'hostaddr'].includes(key.toLowerCase())) {
      return `DATABASE_URL sets "${key}", which can point to another computer`;
    }
  }
  return LOCAL_HOSTS.has(url.hostname) ? null : 'DATABASE_URL is not on this computer';
}

/** Ends the process before anything is written, unless DATABASE_URL is a local database. */
export function requireLocalDatabase(databaseUrl = process.env.DATABASE_URL) {
  const reason = notLocalReason(databaseUrl);
  if (!reason) return;
  console.error(
    `refusing: ${reason}. This script holds old lesson text and replaces whole courses, so it only ` +
      'runs on a local test database. For the live site use scripts/import-course-safe.ts or a ' +
      'reviewed db/ops file (docs/runbooks/course-go-live.md).'
  );
  process.exit(1);
}
