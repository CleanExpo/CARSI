/**
 * Content negotiation for Accept: text/markdown (acceptmarkdown.com).
 * A browser Accept list that prefers text/html, or ties markdown with html,
 * stays on HTML. An explicit markdown preference does not.
 */

type MediaRange = { type: string; q: number };

export function parseAccept(header: string | null | undefined): MediaRange[] {
  if (!header) return [];
  const out: MediaRange[] = [];
  for (const part of header.split(',')) {
    const bits = part.split(';').map((s) => s.trim()).filter(Boolean);
    const type = bits[0]?.toLowerCase();
    if (!type) continue;
    let q = 1;
    for (const param of bits.slice(1)) {
      const match = /^q=([0-9]*\.?[0-9]+)$/i.exec(param);
      if (!match) continue;
      const parsed = Number(match[1]);
      q = Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : 0;
    }
    out.push({ type, q });
  }
  return out;
}

/** True when the client asked for markdown ahead of HTML. */
export function prefersMarkdown(header: string | null | undefined): boolean {
  const ranges = parseAccept(header);
  const markdown = ranges.find((r) => r.type === 'text/markdown');
  if (!markdown || markdown.q <= 0) return false;
  const html = ranges.find((r) => r.type === 'text/html');
  if (!html) return true;
  return markdown.q > html.q;
}
