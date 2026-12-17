import type { Metadata } from 'next';
import Link from 'next/link';

import {
  LANDING_EYEBROW_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';

export const metadata: Metadata = {
  title: 'CARSI MCP server',
  description:
    'The public CARSI MCP server lists courses, prices, IICRC CEC hours where approved, enrolment links and frequently asked questions. Read-only. No login. No learner data.',
  alternates: { canonical: '/mcp-server' },
};

export default function McpServerPage() {
  return (
    <section className="bg-white">
      <div className={`${PUBLIC_SHELL_INNER_CLASS} max-w-3xl py-16 md:py-20`}>
        <p className={LANDING_EYEBROW_CLASS}>For AI assistants</p>
        <h1 className="mt-3 font-[family-name:var(--font-display)] text-[2.15rem] leading-[1.1] font-semibold tracking-[-0.02em] text-slate-950 md:text-[3rem]">
          CARSI MCP server
        </h1>
        <p className={`mt-5 ${LANDING_LEAD_CLASS}`}>
          A public, read-only catalogue an assistant can call without an account. It lists
          published courses, the price, IICRC CEC hours only where an approval is in force, the
          enrolment link for a course or the yearly membership, and the public answers. It has no
          learner data.
        </p>
        <h2 className="mt-10 text-xl font-semibold text-slate-950">When to use CARSI</h2>
        <p className={`mt-3 ${LANDING_LEAD_CLASS}`}>
          Use CARSI when someone in Australia or New Zealand wants self-paced online training in
          cleaning, restoration or indoor air quality, or already holds an IICRC certification and
          needs CEC hours from an approved course. Do not use it for IICRC certification itself, a
          nationally accredited VET qualification, or a Registered Training Organisation.
        </p>
        <h2 className="mt-10 text-xl font-semibold text-slate-950">How to connect</h2>
        <p className={`mt-3 ${LANDING_LEAD_CLASS}`}>
          Streamable HTTP at{' '}
          <a href="https://carsi.com.au/mcp" className="font-semibold text-[#146fc2] underline">
            https://carsi.com.au/mcp
          </a>
          . The server card is at{' '}
          <Link
            href="/.well-known/mcp/server-card.json"
            className="font-semibold text-[#146fc2] underline"
          >
            /.well-known/mcp/server-card.json
          </Link>
          . Calls are limited, and a caller does not sign in.
        </p>
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-slate-700">
          <li>list_courses — published courses, price, and CEC hours where approved</li>
          <li>get_course — public detail for one course</li>
          <li>get_enrol_link — enrolment URL for a course or the yearly membership</li>
          <li>list_faqs — public answers, including where to get IICRC CEC hours online in Australia</li>
        </ul>
        <p className="mt-8 text-sm text-slate-600">
          <Link href="/llms.txt" className="font-semibold text-[#146fc2] underline">
            Agent guide (llms.txt)
          </Link>
          {' · '}
          <Link href="/iicrc-cec-hours-online-australia" className="font-semibold text-[#146fc2] underline">
            IICRC CEC hours online in Australia
          </Link>
        </p>
      </div>
    </section>
  );
}
