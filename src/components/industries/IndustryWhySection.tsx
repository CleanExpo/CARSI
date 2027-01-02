import type { LucideIcon } from 'lucide-react';

import {
  PageSection,
  PANEL_BODY,
  PANEL_SOFT,
  PANEL_TITLE,
} from '@/components/marketing/page/PageSection';

interface WhyCard {
  icon: LucideIcon;
  title: string;
  description: string;
  color: string;
}

interface IndustryWhySectionProps {
  industryName: string;
  headline: string;
  headlineAccent: string;
  accentColor?: string;
  cards: WhyCard[];
}

export function IndustryWhySection({ headline, headlineAccent, cards }: IndustryWhySectionProps) {
  return (
    <PageSection
      title={`${headline} ${headlineAccent}`}
      lead="Training organised around the constraints technicians meet on site, with a clear path from task to course."
      size="md"
    >
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {cards.map((card, i) => (
          <article key={card.title} className={PANEL_SOFT}>
            <p className="font-[family-name:var(--font-display)] text-4xl leading-none font-semibold text-[#0f5fa8] tabular-nums">
              {String(i + 1).padStart(2, '0')}
            </p>
            <h3 className={`mt-8 ${PANEL_TITLE}`}>{card.title}</h3>
            <p className={`mt-3 ${PANEL_BODY}`}>{card.description}</p>
          </article>
        ))}
      </div>
    </PageSection>
  );
}
