import Link from 'next/link';

import { BUTTON_BLUE, BUTTON_OUTLINE } from '@/components/marketing/buttons';
import {
  PageSection,
  PANEL_BODY,
  PANEL_TITLE,
  SectionHead,
} from '@/components/marketing/page/PageSection';
import { IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
import {
  cleanerUpgrades,
  industryAddonContent,
  type IndustryAddonVariant,
} from '@/lib/marketing/industry-page-data';

interface ContractorAddOnsProps {
  accentColor?: string;
  variant?: IndustryAddonVariant;
}

export function ContractorAddOns({ variant = 'default' }: ContractorAddOnsProps) {
  const content = industryAddonContent[variant];

  return (
    <>
      <PageSection tone="soft">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
          <div>
            <SectionHead title={`${content.title} ${content.titleAccent}`} size="md" />
            <p className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
              {content.body}
            </p>
          </div>
          <ol className="border-t border-slate-300">
            {content.panels.map((panel, index) => (
              <li
                key={panel.name}
                className="grid grid-cols-[3rem_1fr] gap-5 border-b border-slate-300 py-7"
              >
                <p className="font-[family-name:var(--font-display)] text-3xl leading-none font-semibold text-[#0f5fa8] tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </p>
                <div>
                  <h3 className={PANEL_TITLE}>{panel.name}</h3>
                  <p className={`mt-2 ${PANEL_BODY}`}>{panel.requirement}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </PageSection>

      {content.showUpgrades ? (
        <PageSection
          title="Upgrade your service offering"
          size="md"
          lead={
            <p>
              ISSA-aligned cleaning businesses can add CARSI restoration courses to build
              restoration skills. CARSI is an {IICRC_APPROVED_CEC_PROVIDER}; it does not deliver
              IICRC certification, and CEC hours apply only to courses the IICRC has approved.
            </p>
          }
        >
          <dl className="border-t border-slate-300">
            {cleanerUpgrades.map((upgrade) => (
              <div
                key={upgrade.base}
                className="grid gap-1 border-b border-slate-300 py-6 md:grid-cols-2 md:items-baseline md:gap-10"
              >
                <dt className="font-[family-name:var(--font-display)] text-xl font-semibold text-slate-950 md:text-2xl">
                  {upgrade.base} plus{' '}
                  {upgrade.addon.charAt(0).toLowerCase() + upgrade.addon.slice(1)}
                </dt>
                <dd className={PANEL_BODY}>{upgrade.benefit}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <Link href="/courses" className={BUTTON_BLUE}>
              Browse courses
            </Link>
            <Link href="/pathways" className={BUTTON_OUTLINE}>
              View learning pathways
            </Link>
          </div>
        </PageSection>
      ) : null}
    </>
  );
}
