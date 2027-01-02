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

export function IndustryHero({
  scene,
  headline,
  headlineAccent,
  description,
  disciplines,
  stats,
}: IndustryHeroProps) {
  // Equipment close-up in the corner, unless the industry's own photo is already one.
  const inset: PageSceneKey = scene === 'industry:plumbing-trades' ? 'thermal' : 'youtube';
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
