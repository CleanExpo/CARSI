/**
 * The one rule for which video an address points to. The course page
 * (src/lib/video/course-video-claims.ts) and the daily guard
 * (scripts/check-live-video-claims.mjs) both use it, so they cannot disagree.
 */
const YOUTUBE =
  /(?:youtube(?:-nocookie)?\.com\/(?:watch\/?\?(?:[^#]*[&;])?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/i;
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
 * A YouTube or Vimeo id, or the file name without its extension. Host, version, transformation
 * and query differences do not make the same recording look like a different one.
 *
 * @param {string} url
 * @returns {string}
 */
export function videoKey(url) {
  const value = decodeEscapes(url).trim();
  const youtube = value.match(YOUTUBE);
  if (youtube) return `youtube:${youtube[1]}`;
  const vimeo = value.match(VIMEO);
  if (vimeo) return `vimeo:${vimeo[1]}`;
  const file = value.split(/[?#]/)[0].split('/').pop() ?? '';
  return file.replace(/\.[a-z0-9]+$/i, '').toLowerCase();
}
