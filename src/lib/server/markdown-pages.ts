import { loadAgentCatalogue } from '@/lib/agents/public-catalogue';
import { getPublicSiteUrl } from '@/lib/env/public-url';
import {
  cecMarkdown,
  courseMarkdown,
  coursesMarkdown,
  enrolMarkdown,
  homeMarkdown,
  markdownNotFoundBody,
  markdownResponse,
  membershipMarkdown,
  type AgentCatalogue,
} from '@/lib/seo/agent-markdown';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function catalogue(): Promise<{ origin: string; catalogue: AgentCatalogue }> {
  return { origin: getPublicSiteUrl(), catalogue: await loadAgentCatalogue() };
}

export async function homeMarkdownResponse(): Promise<Response> {
  const { origin, catalogue: facts } = await catalogue();
  return markdownResponse(homeMarkdown(origin, facts));
}

export async function coursesMarkdownResponse(): Promise<Response> {
  const { origin, catalogue: facts } = await catalogue();
  return markdownResponse(coursesMarkdown(origin, facts));
}

export async function membershipMarkdownResponse(): Promise<Response> {
  const { origin, catalogue: facts } = await catalogue();
  return markdownResponse(membershipMarkdown(origin, facts.membership));
}

export async function cecMarkdownResponse(): Promise<Response> {
  const { origin, catalogue: facts } = await catalogue();
  return markdownResponse(cecMarkdown(origin, facts));
}

export async function courseMarkdownResponse(slug: string, enrol: boolean): Promise<Response> {
  const { origin, catalogue: facts } = await catalogue();
  if (!facts.available) {
    return markdownResponse(
      '# Course list unavailable\n\nThe course list is not available right now. Please try again shortly.\n\nSee https://carsi.com.au/llms.txt\n',
      503
    );
  }
  const course = facts.courses.find((item) => item.slug === slug.toLowerCase());
  if (!course) return markdownResponse(markdownNotFoundBody(`/courses/${slug}`), 404);
  return markdownResponse(enrol ? enrolMarkdown(origin, course) : courseMarkdown(origin, course));
}
