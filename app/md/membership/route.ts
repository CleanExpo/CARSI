import { membershipMarkdownResponse } from '@/lib/server/markdown-pages';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export function GET(): Promise<Response> {
  return membershipMarkdownResponse();
}
