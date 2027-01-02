import Link from 'next/link';

import {
  PageSection,
  PANEL_BODY,
  PANEL_LINK,
  PANEL_TITLE,
  PANEL_WHITE,
} from '@/components/marketing/page/PageSection';
import type { IndustrySearchTopic } from '@/lib/marketing/industry-track1-topics';

interface IndustrySearchTopicsProps {
  title: string;
  body: string;
  topics: IndustrySearchTopic[];
}

export function IndustrySearchTopics({ title, body, topics }: IndustrySearchTopicsProps) {
  return (
    <PageSection tone="blue" title={title} lead={body} size="md">
      <div className="grid gap-5 md:grid-cols-2">
        {topics.map((topic) => (
          <Link
            key={topic.href + topic.title}
            href={topic.href}
            className={`${PANEL_WHITE} ${PANEL_LINK}`}
          >
            <h3 className={`${PANEL_TITLE} group-hover:text-[#0f5fa8]`}>{topic.title}</h3>
            <p className={`mt-3 ${PANEL_BODY}`}>{topic.body}</p>
            <dl className="mt-6 grid gap-5 border-t border-slate-200 pt-6 text-[15px] leading-relaxed sm:grid-cols-2">
              <div>
                <dt className="font-semibold text-slate-950">On the job</dt>
                <dd className="mt-1 text-slate-600">{topic.jobContext}</dd>
              </div>
              <div>
                <dt className="font-semibold text-slate-950">What you can do after</dt>
                <dd className="mt-1 text-slate-600">{topic.outcome}</dd>
              </div>
            </dl>
            <span className="mt-auto pt-6 font-semibold text-[#146fc2]">{topic.cta}</span>
          </Link>
        ))}
      </div>
    </PageSection>
  );
}
