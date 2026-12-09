import { courseMarkdownResponse } from '@/lib/server/markdown-pages';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
): Promise<Response> {
  return context.params.then(({ slug }) => courseMarkdownResponse(slug, false));
}
