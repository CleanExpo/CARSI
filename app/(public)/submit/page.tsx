import { ArrowUpRight } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { DISPLAY_XL } from '@/components/marketing/buttons';
import {
  COMMUNITY_CARD_CLASS,
  CommunityHubShell,
} from '@/components/marketing/hub/CommunityHubShell';
import { PANEL_BODY, PANEL_TITLE } from '@/components/marketing/page/PageSection';

export const metadata: Metadata = {
  title: 'Submit to CARSI Hub | Industry Resource Directory',
  description:
    "Submit your podcast, YouTube channel, business profile, event, job listing, article, or news source to the CARSI Industry Hub — Australia's resource directory for restoration, HVAC, and cleaning trade professionals.",
  alternates: { canonical: 'https://carsi.com.au/submit' },
};

interface SubmissionType {
  type: string;
  title: string;
  description: string;
  detail: string;
}

const SUBMISSION_TYPES: SubmissionType[] = [
  {
    type: 'podcast',
    title: 'Podcast',
    description: 'Submit a podcast show for inclusion in the CARSI podcast directory.',
    detail: 'Restoration, HVAC, cleaning, IAQ, and adjacent trades.',
  },
  {
    type: 'youtube_channel',
    title: 'YouTube Channel',
    description: 'Nominate a YouTube channel that produces quality trade content.',
    detail: 'Educational, how-to, product reviews, and industry commentary.',
  },
  {
    type: 'professional',
    title: 'Professional Profile',
    description: 'List yourself or a colleague in the CARSI professional directory.',
    detail: 'Technicians, consultants, trainers, and industry specialists.',
  },
  {
    type: 'event',
    title: 'Industry Event',
    description: 'Submit a conference, trade show, workshop, or webinar.',
    detail: 'Australian and international events relevant to the trades.',
  },
  {
    type: 'job',
    title: 'Job Listing',
    description: 'Post a job opening for restoration, HVAC, or cleaning trade roles.',
    detail: 'Full-time, part-time, contract, and apprenticeship positions.',
  },
  {
    type: 'article',
    title: 'Article',
    description: 'Submit a technical article, case study, or industry opinion piece.',
    detail: 'Original content from practitioners, researchers, and vendors.',
  },
  {
    type: 'case_study',
    title: 'Field Case Study',
    description: 'Submit an anonymised job note or field observation for CARSI review.',
    detail: 'Methods, limits, outcomes, lessons, sources, and no customer-identifying details.',
  },
  {
    type: 'news_source',
    title: 'News Source',
    description: 'Nominate an industry publication or news outlet for the directory.',
    detail: 'Newsletters, magazines, journals, and online publications.',
  },
];

export default function SubmitIndexPage() {
  return (
    <CommunityHubShell
      current="/submit"
      scene="submit"
      inset="fire-check"
      title="Submit to the hub"
      description="Help us build Australia’s most comprehensive resource directory for restoration, HVAC, and cleaning trade professionals. All submissions are reviewed before publication."
    >
      <h2 className={`text-slate-950 ${DISPLAY_XL}`}>What would you like to add?</h2>
      <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {SUBMISSION_TYPES.map((item) => (
          <li key={item.type}>
            <Link href={`/submit/${item.type}`} className={COMMUNITY_CARD_CLASS}>
              <ArrowUpRight
                className="h-7 w-7 self-end text-slate-500 transition-colors group-hover:text-[#146fc2]"
                aria-hidden
              />
              <h3 className={`mt-8 ${PANEL_TITLE}`}>{item.title}</h3>
              <p className={`mt-3 ${PANEL_BODY}`}>{item.description}</p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.detail}</p>
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-12 max-w-3xl text-base leading-relaxed text-slate-600">
        All submissions are reviewed by the CARSI editorial team. We aim to respond within 5
        business days. Approved listings are published free of charge. For commercial advertising,{' '}
        <Link href="/contact" className="font-semibold text-[#146fc2] underline underline-offset-4">
          contact CARSI
        </Link>
        .
      </p>
    </CommunityHubShell>
  );
}
