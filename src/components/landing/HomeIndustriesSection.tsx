import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

import {
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { DISPLAY_XL } from '@/components/marketing/buttons';
import { AcronymTooltip } from '@/components/ui/AcronymTooltip';
import { getIndustryScene } from '@/lib/marketing/page-scenes';

const SECTORS = [
  {
    slug: 'healthcare',
    label: 'Healthcare',
    description: 'Infection control and moisture response for clinical environments.',
  },
  {
    slug: 'facility-management',
    label: 'Facility management',
    description:
      'Team records and published seat prices for the crews on hospital, aged-care and hotel contracts.',
  },
  {
    slug: 'hospitality',
    label: 'Hotels & Resorts',
    description: 'Training for the crews who dry, clean and deodorise rooms between guests.',
  },
  {
    slug: 'government-defence',
    label: 'Government & Defence',
    description: 'Documented procedures for secure sites and public assets.',
  },
  {
    slug: 'commercial-cleaning',
    label: 'Commercial Cleaning',
    description: 'Core chemistry, equipment, and safe work practice for professional crews.',
  },
  {
    slug: 'aged-care',
    label: 'Aged Care',
    description: 'Gentle, low-disruption remediation around vulnerable residents.',
  },
  {
    slug: 'mining',
    label: 'Mining & Resources',
    description: 'Heavy-duty response for remote sites and demanding rosters.',
  },
  {
    slug: 'education',
    label: 'Education',
    description: 'Safe remediation for classrooms, halls, and boarding facilities.',
  },
  {
    slug: 'property-management',
    label: 'Property Management',
    description: 'Make-good and water response that keeps tenancies moving.',
  },
  {
    slug: 'strata',
    label: 'Strata & Body Corporate',
    description: 'Shared-asset restoration with clear scopes and committee-ready reports.',
  },
  {
    slug: 'retail',
    label: 'Retail & Shopping Centres',
    description: 'After-hours response that keeps doors open and stock protected.',
  },
  {
    slug: 'childcare',
    label: 'Childcare',
    description: 'Meticulous hygiene and mould response for early learning spaces.',
  },
  {
    slug: 'construction',
    label: 'Construction',
    description: 'Moisture management and handover cleans for new builds.',
  },
] as const;

const PANELS = 4;

/** Four sectors as tall photo panels that open up when pointed at; the rest follow as links. */
export function HomeIndustriesSection() {
  return (
    <section
      aria-labelledby="home-industries-heading"
      className="overflow-hidden bg-white py-20 md:py-32"
    >
      <div className={PUBLIC_SHELL_INNER_CLASS}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-end lg:gap-20">
          <h2 id="home-industries-heading" className={`text-slate-950 ${DISPLAY_XL}`}>
            Trained for every sector you serve
          </h2>
          <p className={`${LANDING_LEAD_CLASS} text-slate-600`}>
            From hospitals to hotels, sector-specific pathways prepare crews for the standards each
            workplace expects, including <AcronymTooltip term="IICRC" /> continuing education.
          </p>
        </div>

        <ul className="panel-row -mx-[3vw] mt-12 flex snap-x snap-mandatory [scroll-padding-inline:3vw] gap-3 overflow-x-auto px-[3vw] pb-2 md:mt-16 lg:mx-0 lg:h-[34rem] lg:gap-4 lg:overflow-visible lg:px-0 lg:pb-0">
          {SECTORS.slice(0, PANELS).map((sector) => {
            const scene = getIndustryScene(sector.slug);
            if (!scene) return null;
            return (
              <li
                key={sector.slug}
                className="relative h-[26rem] w-[78vw] shrink-0 snap-start overflow-hidden rounded-3xl bg-[#071426] sm:w-[46vw] lg:h-auto lg:w-auto lg:min-w-0"
              >
                <Link
                  href={`/industries/${sector.slug}`}
                  className="group absolute inset-0 rounded-3xl text-white focus-visible:ring-4 focus-visible:ring-[#7cc4ff] focus-visible:outline-none focus-visible:ring-inset"
                >
                  <Image
                    src={scene.src}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 44vw, 78vw"
                    className="object-cover"
                    style={{ objectPosition: scene.focus }}
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-[#071426] via-[#071426]/45 to-[#071426]/5" />
                  <span className="absolute inset-x-0 bottom-0 block p-6">
                    <span className="block font-[family-name:var(--font-display)] text-2xl leading-tight font-semibold">
                      {sector.label}
                    </span>
                    <span className="mt-2 block text-sm leading-relaxed text-[#dce7f2] lg:line-clamp-3">
                      {sector.description}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        <ul className="mt-8 flex flex-wrap gap-2.5">
          {SECTORS.slice(PANELS).map((sector) => (
            <li key={sector.slug}>
              <Link
                href={`/industries/${sector.slug}`}
                className="inline-flex min-h-11 items-center rounded-full border border-slate-300 px-5 text-sm font-semibold text-slate-800 transition hover:border-[#146fc2] hover:text-[#146fc2] focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none"
              >
                {sector.label}
              </Link>
            </li>
          ))}
          <li>
            <Link
              href="/industries"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[#071426] px-5 text-sm font-semibold text-white transition hover:bg-[#146fc2] focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:ring-offset-2 focus-visible:outline-none"
            >
              View all industries
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </Link>
          </li>
        </ul>
      </div>
    </section>
  );
}
