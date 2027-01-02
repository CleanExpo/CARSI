import { ArrowUpRight } from 'lucide-react';

import { PageSection, PANEL_BODY } from '@/components/marketing/page/PageSection';

export type IndustryEvidenceLink = {
  title: string;
  publisher: string;
  context: string;
  href: string;
};

interface IndustryEvidenceLinksProps {
  links: IndustryEvidenceLink[];
  presentation?: 'default' | 'role-guide';
}

export function IndustryEvidenceLinks({
  links,
  presentation = 'default',
}: IndustryEvidenceLinksProps) {
  return (
    <PageSection
      tone={presentation === 'role-guide' ? 'soft' : 'white'}
      headingId="industry-evidence-heading"
      title="Check the current guidance before work starts"
      lead="These public sources support the market and compliance context on this page. Site procedures, contracts and regulator guidance always take priority for the job at hand."
      size="md"
    >
      <ul className="border-t border-slate-300">
        {links.map((link) => (
          <li key={link.href} className="border-b border-slate-300">
            <a
              href={link.href}
              target="_blank"
              rel="noreferrer"
              className="group grid gap-2 py-6 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-10"
            >
              <span>
                <h3 className="text-lg leading-snug font-semibold text-slate-950 group-hover:text-[#146fc2] md:text-xl">
                  {link.title}
                </h3>
                <span className="mt-1 block text-[15px] text-slate-600">{link.publisher}</span>
              </span>
              <span className={PANEL_BODY}>{link.context}</span>
              <ArrowUpRight
                className="hidden h-6 w-6 text-slate-500 group-hover:text-[#146fc2] md:block"
                aria-hidden
              />
            </a>
          </li>
        ))}
      </ul>
    </PageSection>
  );
}
