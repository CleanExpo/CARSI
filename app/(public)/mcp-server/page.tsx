import type { Metadata } from 'next';
import Link from 'next/link';

import { PhotoSection } from '@/components/marketing/page/PagePhoto';
import {
  LinkRows,
  PageSection,
  PANEL_BODY,
  PANEL_WHITE,
  SectionHead,
} from '@/components/marketing/page/PageSection';
import { PageHero } from '@/components/marketing/page/PageHero';

const TOOLS = [
  { name: 'list_courses', body: 'Published courses, price, and CEC hours where approved.' },
  { name: 'get_course', body: 'Public detail for one course.' },
  { name: 'get_enrol_link', body: 'Enrolment URL for a course or the yearly membership.' },
  {
    name: 'list_faqs',
    body: 'Public answers, including where to get IICRC CEC hours online in Australia.',
  },
] as const;

export const metadata: Metadata = {
  title: 'CARSI MCP server',
  description:
    'The public CARSI MCP server lists courses, prices, IICRC CEC hours where approved, enrolment links and frequently asked questions. Read-only. No login. No learner data.',
  alternates: { canonical: '/mcp-server' },
};

export default function McpServerPage() {
  return (
    <>
      <PageHero
        scene="laptop-desk"
        inset="moisture-map"
        title="CARSI MCP server"
        lead="A public, read-only catalogue an AI assistant can call without an account. It lists published courses, the price, IICRC CEC hours only where an approval is in force, the enrolment link for a course or the yearly membership, and the public answers. It has no learner data."
      />

      <PhotoSection scene="whole-job" side="left">
        <SectionHead title="When to use CARSI" size="md" />
        <p className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
          Use CARSI when someone in Australia or New Zealand wants self-paced online training in
          cleaning, restoration or indoor air quality, or already holds an IICRC certification and
          needs CEC hours from an approved course. Do not use it for IICRC certification itself, a
          nationally accredited VET qualification, or a Registered Training Organisation.
        </p>
      </PhotoSection>

      <PageSection
        tone="soft"
        title="How to connect"
        size="md"
        lead={
          <p>
            Streamable HTTP at{' '}
            <a
              href="https://carsi.com.au/mcp"
              className="font-semibold text-[#146fc2] underline underline-offset-4"
            >
              https://carsi.com.au/mcp
            </a>
            . The server card is at{' '}
            <Link
              href="/.well-known/mcp/server-card.json"
              className="font-semibold break-words text-[#146fc2] underline underline-offset-4"
            >
              /.well-known/mcp/server-card.json
            </Link>
            . Calls are limited, and a caller does not sign in.
          </p>
        }
      >
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {TOOLS.map((tool) => (
            <li key={tool.name} className={PANEL_WHITE}>
              <h3 className="font-mono text-lg font-semibold text-[#146fc2]">{tool.name}</h3>
              <p className={`mt-3 ${PANEL_BODY}`}>{tool.body}</p>
            </li>
          ))}
        </ul>
      </PageSection>

      <PageSection title="Read more" size="md">
        <LinkRows
          items={[
            {
              href: '/llms.txt',
              title: 'Agent guide (llms.txt)',
              body: 'The plain-text summary of CARSI for AI assistants.',
            },
            {
              href: '/iicrc-cec-hours-online-australia',
              title: 'IICRC CEC hours online in Australia',
              body: 'Where the hours come from and which courses carry them.',
            },
          ]}
        />
      </PageSection>
    </>
  );
}
