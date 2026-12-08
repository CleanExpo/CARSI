// The one place a value is put into a command string. Course paths on the Mac Mini live under
// "/Volumes/Mini Mini 2T Storage/..."; an unquoted path splits at the first space and the command
// reads "/Volumes/Mini". Every substitution into a bash -c string or NODE_OPTIONS goes through here.

/** Quote one value as a single bash word (single quotes; an inner ' becomes '\''). */
export function shArg(value) {
  const s = String(value);
  if (s.includes('\0')) throw new Error('shArg: a NUL byte cannot be passed in a command string');
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

/**
 * NODE_OPTIONS value that preloads one file. Node splits NODE_OPTIONS on spaces unless a value is
 * in double quotes, inside which \ escapes the next character.
 */
export function nodeRequireOption(file) {
  const p = String(file).replace(/\\/g, '/');
  return `--require "${p.replace(/["\\]/g, (c) => `\\${c}`)}"`;
}
