/**
 * The one rule for which video an address points to. The course page
 * (src/lib/video/course-video-claims.ts) and the daily guard
 * (scripts/check-live-video-claims.mjs) both use it, so they cannot disagree.
 */
const YOUTUBE_HOST = /(?:youtube(?:-nocookie)?\.com|youtu\.be)\//i;
const YOUTUBE_PATH = /(?:youtube(?:-nocookie)?\.com\/(?:embed|shorts|live|v)|youtu\.be)\/([\w-]{11})/i;
const YOUTUBE_WATCH = /[?&;]v=([\w-]{11})/gi;
const VIMEO = /vimeo\.com\/(?:[\w-]+\/)*(\d{6,})/i;

/** Undo HTML, JSON and JavaScript escaping, so an address reads the same wherever it was written. */
export function decodeEscapes(text) {
  let value = text;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = value
      .replace(/\\+u([0-9a-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/\\+\//g, '/')
      .replace(/&#x([0-9a-f]{1,4});/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
      .replace(/&#(\d{1,5});/g, (_, code) => String.fromCharCode(Number(code)))
      .replace(/&(quot|apos|lt|gt|equals|sol|quest|amp);/gi, (_, name) => ENTITIES[name.toLowerCase()]);
    if (next === value) break;
    value = next;
  }
  return value;
}
const ENTITIES = { quot: '"', apos: "'", lt: '<', gt: '>', equals: '=', sol: '/', quest: '?', amp: '&' };

/**
 * A YouTube or Vimeo id, or for a file: its host, its Cloudinary account and its name without the
 * extension. Version, transformation and query differences do not make the same recording look
 * like a different one, and the same file name on another host is not the same recording.
 *
 * A YouTube link that names two different videos is `youtube:ambiguous`, which no review can clear.
 *
 * @param {string} url
 * @returns {string}
 */
export function videoKey(url) {
  const value = decodeEscapes(url).trim();
  const [address] = value.split('#');
  if (YOUTUBE_HOST.test(address)) {
    const ids = new Set([...address.matchAll(YOUTUBE_WATCH)].map((match) => match[1]));
    const path = address.match(YOUTUBE_PATH);
    if (path) ids.add(path[1]);
    if (ids.size > 1) return 'youtube:ambiguous';
    if (ids.size === 1) return `youtube:${[...ids][0]}`;
  }
  const vimeo = address.match(VIMEO);
  if (vimeo) return `vimeo:${vimeo[1]}`;
  const [path] = address.split('?');
  const name = (path.split('/').pop() ?? '').replace(/\.[a-z0-9]+$/i, '');
  const host = path.match(/^(?:https?:)?\/\/(?:www\.)?([^/]+)/i)?.[1] ?? '';
  const account = /^res\.cloudinary\.com$/i.test(host) ? `/${path.split('/')[3] ?? ''}` : '';
  return name && `${host}${account}/${name}`.toLowerCase();
}
