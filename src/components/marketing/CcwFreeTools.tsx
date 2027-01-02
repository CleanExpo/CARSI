import { ArrowUpRight } from 'lucide-react';

import { PageSection, PANEL_BODY } from '@/components/marketing/page/PageSection';
import { ccwFreeTools } from '@/lib/marketing/ccw-free-tools';

/**
 * CCW tools block for CCW-CARSI marketing pages. Never render it in a CEC-approved course.
 * Pages that sell paid entry pass a neutral heading, so "free" never reads as free entry.
 */
export function CcwFreeTools({ heading = 'Free CCW tools' }: { heading?: string }) {
  return (
    <PageSection
      headingId="ccw-tools-heading"
      title={heading}
      lead="From Carpet Cleaners Warehouse. They open on the CCW website."
      size="md"
    >
      <ul className="border-t border-slate-300">
        {ccwFreeTools.map((tool) => (
          <li key={tool.url} className="border-b border-slate-300">
            <a
              href={tool.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group grid gap-1 py-6 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-10 md:py-8"
            >
              <span className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950 group-hover:text-[#146fc2]">
                {tool.title}
              </span>
              <span className={PANEL_BODY}>{tool.description}</span>
              <ArrowUpRight
                className="hidden h-7 w-7 text-slate-500 group-hover:text-[#146fc2] md:block"
                aria-hidden
              />
            </a>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
