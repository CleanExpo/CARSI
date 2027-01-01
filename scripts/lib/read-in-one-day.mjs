/**
 * Read something live and say when, so it can be judged by the approvals of that moment. An approval
 * ends at 00:00 UTC. When a read spans that midnight nobody can tell which day's answer it holds, so
 * it is made once more; a second one that spans it throws, and the caller reports "could not check".
 *
 * @template T
 * @param {() => Promise<T>} read
 * @param {() => Date} [clock]
 * @returns {Promise<{ value: T, at: Date }>}
 */
export async function readInOneDay(read, clock = () => new Date()) {
  const day = (/** @type {Date} */ at) => at.toISOString().slice(0, 10);
  for (let tries = 0; tries < 2; tries += 1) {
    const started = clock();
    const value = await read();
    const at = clock();
    if (day(started) === day(at)) return { value, at };
  }
  throw new Error('it could not be read within one UTC day');
}
