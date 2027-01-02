import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';

import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { PageHero } from '@/components/marketing/page/PageHero';
import type { PageSceneKey } from '@/lib/marketing/page-scenes';

interface Discipline {
  code?: string;
  label: string;
  color: string;
}

interface Stat {
  value: string;
  label: string;
  sourceHref?: string;
  sourceLabel?: string;
}

interface IndustryHeroProps {
  icon: LucideIcon;
  /** Photo for this industry, from `page-scenes.ts`. */
  scene: PageSceneKey;
  industryName: string;
  accentColor: string;
  headline: string;
  headlineAccent: string;
  description: string;
  disciplines: Discipline[];
  stats: Stat[];
}

/** Second photo for each industry hero, chosen so the main industries do not share one. */
const INDUSTRY_INSETS: Partial<Record<PageSceneKey, PageSceneKey>> = {
  'industry:healthcare': 'containment',
  'industry:aged-care': 'clinic',
  'industry:hospitality': 'stone-floor',
  'industry:facility-management': 'carpet-office',
  'industry:government-defence': 'slab-test',
  'industry:commercial-cleaning': 'hard-floor',
  'industry:education': 'carpet-office',
  'industry:insurance': 'flood-crew',
  'industry:strata': 'city-windows',
  'industry:mining': 'drying-room',
  'industry:construction': 'supervisor',
  'industry:property-management': 'timber-floor',
  'industry:real-estate': 'leather',
  'industry:emergency-management': 'van',
  'industry:caravan-parks': 'flood-crew',
  'industry:food-processing': 'hard-floor',
  'industry:museums-cultural': 'thermal',
};

export function IndustryHero({
  scene,
  headline,
  headlineAccent,
  description,
  disciplines,
  stats,
}: IndustryHeroProps) {
  const inset = INDUSTRY_INSETS[scene] ?? 'moisture-map';
  return (
    <PageHero
      title={`${headline} ${headlineAccent}`}
      lead={
        <>
          <p>{description}</p>
          {/* Subject only: an IICRC discipline acronym never names what CARSI teaches. */}
          <p className="text-white">{disciplines.map((d) => d.label).join(', ')}.</p>
        </>
      }
      actions={
        <>
          <Link href="#industry-courses" className={BUTTON_WHITE}>
            See the courses
          </Link>
          <Link href="/contact" className={BUTTON_ON_DARK}>
            Ask about team training
          </Link>
        </>
      }
      stats={stats.slice(0, 4).map(({ value, label }) => ({ value, label }))}
      scene={scene}
      inset={inset}
    />
  );
}
