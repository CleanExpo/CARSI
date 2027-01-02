import { ArrowUpRight, PlayCircle } from 'lucide-react';
import Link from 'next/link';

import { BUTTON_BLUE, BUTTON_ON_DARK } from '@/components/marketing/buttons';
import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { PublicLogo } from '@/components/landing/PublicLogo';
import { CookieSettingsButton } from '@/components/privacy/CookieSettingsButton';
import { AcronymTooltip } from '@/components/ui/AcronymTooltip';
import { CARSI_SOCIAL_PROFILES } from '@/lib/brand/social-profiles';
import { CARSI_PROVIDER_STATUS } from '@/lib/iicrc/approved-wording';
import { CARSI_ENTITY, postalAddressLine } from '@/lib/seo/carsi-entity';

const LINK_GROUPS = [
  {
    title: 'Training',
    links: [
      { label: 'Courses', href: '/courses' },
      { label: 'Pathways', href: '/pathways' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'Training costs', href: '/restoration-training-cost-australia' },
      { label: 'Free resources', href: '/resources' },
    ],
  },
  {
    title: 'Business and events',
    links: [
      { label: 'Business Coaching', href: '/ccw-training' },
      { label: 'Start Smart', href: '/start-carpet-cleaning-business' },
      { label: 'CARSI Workshop', href: '/workshops/carpet-cleaning' },
      { label: 'Workshop materials', href: '/workshops/carpet-cleaning#materials' },
      { label: 'CARSI Roadshow', href: '/events/ccw-roadshow' },
      { label: 'CCW Melbourne', href: '/ccw-melbourne' },
      { label: 'CCW Sydney', href: '/ccw-sydney' },
    ],
  },
  {
    title: 'Industries',
    links: [
      { label: 'Healthcare', href: '/industries/healthcare' },
      { label: 'Hotels and resorts', href: '/industries/hospitality' },
      { label: 'Facility management', href: '/industries/facility-management' },
      { label: 'Government and defence', href: '/industries/government-defence' },
      { label: 'All industries', href: '/industries' },
    ],
  },
  {
    title: 'Community',
    links: [
      { label: 'Industry news', href: '/news' },
      { label: 'Jobs board', href: '/jobs' },
      { label: 'Industry calendar', href: '/calendar' },
      { label: 'Research', href: '/research' },
      { label: 'YouTube hub', href: '/youtube' },
      { label: 'Community ideas', href: '/ideas' },
      { label: 'Submit content', href: '/submit' },
    ],
  },
  {
    title: 'About CARSI',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Testimonials', href: '/testimonials' },
      { label: 'Podcast', href: '/podcast' },
      { label: 'Authority Hub', href: '/authority' },
      { label: 'For AI assistants', href: '/developers' },
      { label: 'Contact', href: '/contact' },
    ],
  },
] as const;

const LEGAL_LINKS = [
  { label: 'Privacy', href: '/privacy' },
  { label: 'Terms', href: '/terms' },
  { label: 'Refund policy', href: '/refund-policy' },
  { label: 'Support', href: '/support' },
] as const;

/**
 * RestoreAssist — sister product: job software for restoration contractors.
 * The explainer link targets the `#overview` section of the RestoreAssist
 * marketing home (components/landing/concepts/claim-folio/ClaimFolioLanding.tsx
 * in that repo), which carries the product-overview video and `scroll-mt-24`.
 * If that anchor ever moves, the link degrades to the top of the page rather
 * than 404ing, so it is safe to ship ahead of any RestoreAssist deploy.
 */
const RESTOREASSIST_URL = 'https://restoreassist.app';
const RESTOREASSIST_EXPLAINER_URL = 'https://restoreassist.app/#overview';

const TEXT_LINK =
  'rounded-sm text-[#c6d5e6] transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-[#7cc4ff] focus-visible:outline-none';
const OUT_LINK = `inline-flex min-h-10 items-center gap-1.5 text-[15px] font-semibold ${TEXT_LINK}`;

/**
 * Footer for the landing page and every page in the (public) layout. The address, email and social
 * links come from the same records the Organization schema and /llms.txt read.
 */
export function PublicFooter() {
  return (
    <footer className="bg-[#071426] text-white">
      <div className={`${PUBLIC_SHELL_INNER_CLASS} pt-16 pb-10 md:pt-24`}>
        <div className="grid gap-10 border-b border-white/15 pb-14 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-20">
          <div>
            <Link
              href="/"
              aria-label="CARSI home"
              className="inline-block rounded-md focus-visible:ring-2 focus-visible:ring-[#7cc4ff] focus-visible:outline-none"
            >
              <PublicLogo variant="footer" surface="chrome" />
            </Link>
            <p className="mt-8 max-w-[18ch] font-[family-name:var(--font-display)] text-[2rem] leading-[1.08] font-semibold tracking-[-0.025em] text-balance md:text-[3rem]">
              Training that fits around the job site
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/courses" className={BUTTON_BLUE}>
                Start learning free
              </Link>
              <Link href="/pathways" className={BUTTON_ON_DARK}>
                Find my pathway
              </Link>
            </div>
          </div>
          <div className="space-y-5 text-base leading-relaxed text-[#c6d5e6] lg:self-end">
            <p>
              Cleaning and restoration training for Australian technicians, 24/7 online.{' '}
              {CARSI_PROVIDER_STATUS}
            </p>
            <div>
              <a
                href={`mailto:${CARSI_ENTITY.email}`}
                className="rounded-sm text-lg font-semibold text-white underline decoration-white/40 underline-offset-4 transition-colors hover:text-[#7cc4ff] focus-visible:ring-2 focus-visible:ring-[#7cc4ff] focus-visible:outline-none"
              >
                {CARSI_ENTITY.email}
              </a>
              <p className="mt-2 text-[15px]">{postalAddressLine()}</p>
            </div>
          </div>
        </div>

        <nav
          aria-label="Footer"
          className="grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-3 lg:grid-cols-5"
        >
          {LINK_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="font-[family-name:var(--font-display)] text-lg font-semibold">
                {group.title}
              </p>
              <ul className="mt-4">
                {group.links.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={`inline-flex min-h-10 items-center text-[15px] ${TEXT_LINK}`}
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <div className="flex flex-col gap-6 border-t border-white/15 py-8 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="sr-only">Follow CARSI</p>
            <ul className="flex flex-wrap gap-x-7 gap-y-1">
              {CARSI_SOCIAL_PROFILES.map((profile) => (
                <li key={profile.id}>
                  <a
                    href={profile.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={OUT_LINK}
                  >
                    {profile.label}
                    <ArrowUpRight className="h-4 w-4" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap items-center gap-x-7 gap-y-1 text-[15px] text-[#c6d5e6]">
            <span>Job software:</span>
            <a
              href={RESTOREASSIST_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={OUT_LINK}
            >
              RestoreAssist
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </a>
            <a
              href={RESTOREASSIST_EXPLAINER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={OUT_LINK}
            >
              <PlayCircle className="h-4 w-4" aria-hidden />
              Explainer videos
            </a>
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-white/15 pt-8 text-sm text-[#a9bcd1] lg:flex-row lg:items-center lg:justify-between">
          <p>© {new Date().getFullYear()} CARSI Pty Ltd. All rights reserved.</p>
          <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {LEGAL_LINKS.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className={TEXT_LINK}>
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <CookieSettingsButton className={`cursor-pointer ${TEXT_LINK}`} />
            </li>
          </ul>
          <p>
            <AcronymTooltip term="IICRC" />
            <span> CEC continuing education, not an </span>
            <AcronymTooltip term="RTO" />
          </p>
        </div>
      </div>
    </footer>
  );
}
