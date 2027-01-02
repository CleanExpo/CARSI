import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { PageHero } from '@/components/marketing/page/PageHero';
import { PhotoCards, PhotoSection } from '@/components/marketing/page/PagePhoto';
import { getPageScene, type PageSceneKey } from '@/lib/marketing/page-scenes';
import {
  PageSection,
  PANEL_BODY,
  PANEL_LINK,
  PANEL_SOFT,
  PANEL_TITLE,
  PANEL_WHITE,
  SectionHead,
} from '@/components/marketing/page/PageSection';
import {
  PlatformContextualNext,
  PlatformPageHeroFromSurface,
} from '@/components/marketing/platform/PlatformPagePattern';
import { BreadcrumbSchema, FAQSchema } from '@/components/seo';
import {
  getStartSmartLeadPathsForPage,
  getStartSmartOperatingConnections,
  getStartSmartPageFaqs,
  startSmartBasePath,
  startSmartHubFaqs,
  startSmartLeadPaths,
  startSmartPages,
  startSmartReadinessLoop,
  startSmartReadinessRules,
  type StartSmartPage,
  type StartSmartSource,
} from '@/lib/marketing/start-smart';

const HUB_SOURCES: StartSmartSource[] = [
  {
    label: 'IICRC Carpet Cleaning Technician',
    url: 'https://iicrc.org/cct/',
    note: 'Core reference for the art and science of carpet cleaning.',
  },
  {
    label: 'CARSI pricing',
    url: 'https://carsi.com.au/pricing',
    note: 'Membership, online access and course options for learners.',
  },
];

function SourceList({ sources }: { sources: StartSmartSource[] }) {
  return (
    <ul className="border-t border-slate-300">
      {sources.map((source) => (
        <li key={source.url} className="border-b border-slate-300">
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="group grid gap-1 py-6 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center md:gap-10"
          >
            <span className="text-lg font-semibold text-slate-950 group-hover:text-[#146fc2]">
              {source.label}
            </span>
            <span className={PANEL_BODY}>{source.note}</span>
            <ArrowUpRight
              className="hidden h-6 w-6 text-slate-500 group-hover:text-[#146fc2] md:block"
              aria-hidden
            />
          </a>
        </li>
      ))}
    </ul>
  );
}

function ReadinessCards() {
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {startSmartReadinessLoop.map((pillar) => (
        <Link key={pillar.label} href={pillar.href} className={`${PANEL_WHITE} ${PANEL_LINK}`}>
          <h3 className={`${PANEL_TITLE} group-hover:text-[#0f5fa8]`}>{pillar.label}</h3>
          <p className={`mt-3 ${PANEL_BODY}`}>{pillar.summary}</p>
          <p className="mt-6 border-t border-slate-200 pt-5 text-base leading-relaxed text-slate-900">
            <span className="font-semibold">Ask yourself: </span>
            {pillar.proofQuestion}
          </p>
        </Link>
      ))}
    </div>
  );
}

/** Photos for each guide. A new guide gets the first set until it has its own. */
const GUIDE_SCENES: Record<
  string,
  { scene: PageSceneKey; inset: PageSceneKey; steps: PageSceneKey }
> = {
  'no-experience': { scene: 'growth', inset: 'timber-floor', steps: 'presenter' },
  'cleaners-adding-carpet-cleaning': {
    scene: 'leather',
    inset: 'rug-wash',
    steps: 'carpet-office',
  },
  'buying-a-cleaning-business': { scene: 'van', inset: 'quoting', steps: 'owner' },
  'equipment-before-you-buy': { scene: 'hard-floor', inset: 'vehicle', steps: 'drying-room' },
  'chemistry-for-beginners': { scene: 'rug-wash', inset: 'upholstery', steps: 'leather' },
  'quoting-and-pricing': { scene: 'quoting', inset: 'timber-floor', steps: 'supervisor' },
  'certification-and-trust': { scene: 'presenter', inset: 'slab-test', steps: 'submit' },
  'service-models': { scene: 'stone-floor', inset: 'van', steps: 'city-windows' },
};

function guideScenes(slug: string) {
  return GUIDE_SCENES[slug] ?? GUIDE_SCENES['no-experience'];
}

/** Two of these links go to Contact, so photos go by position, not by page. */
const LEAD_PATH_PHOTOS = ['drying-office', 'rug-wash', 'vehicle', 'owner'] as const;

function LeadPathCards({
  items,
}: {
  items: readonly { href: string; title: string; body: string }[];
}) {
  return (
    <PhotoCards
      items={items.map(({ href, title, body }, index) => ({
        href,
        title,
        body,
        photo: getPageScene(LEAD_PATH_PHOTOS[index % LEAD_PATH_PHOTOS.length]),
      }))}
    />
  );
}

export function StartSmartHub({ siteUrl }: { siteUrl: string }) {
  const canonical = `${siteUrl}${startSmartBasePath}`;
  const breadcrumbs = [
    { name: 'CARSI', url: siteUrl },
    { name: 'Start Smart', url: canonical },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <FAQSchema questions={startSmartHubFaqs} />

      <PlatformPageHeroFromSurface
        current={startSmartBasePath}
        scene="carpet-office"
        inset="timber-floor"
        actions={
          <>
            <Link href="#starting-point" className={BUTTON_WHITE}>
              Find your starting point
            </Link>
            <Link href="/courses" className={BUTTON_ON_DARK}>
              Explore courses
            </Link>
          </>
        }
      />

      <PhotoSection scene="rug-wash">
        <SectionHead title="Easy to start, harder to do well" size="md" />
        <p className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
          Carpet cleaning can look like an easy-entry business, but professional results depend on
          fibre knowledge, chemistry, equipment selection, quoting, safety and customer trust. CARSI
          is the education step before the purchase, the pitch or the acquisition.
        </p>
      </PhotoSection>

      <PageSection
        id="starting-point"
        tone="soft"
        title="Where are you starting from?"
        lead="Starting from zero, adding carpet cleaning to a cleaning business, buying a business, or choosing equipment. Pick the guide that matches the decision in front of you."
      >
        <PhotoCards
          columns={4}
          items={startSmartPages.map((page) => ({
            href: `${startSmartBasePath}/${page.slug}`,
            title: page.shortTitle,
            body: page.audience,
            photo: getPageScene(guideScenes(page.slug).scene),
          }))}
        />
      </PageSection>

      <PageSection
        tone="blue"
        title="Equipment, service, chemicals and training have to match"
        lead="A professional carpet cleaning offer is not built by buying a machine first. All four have to fit together before a customer is asked to trust the result."
        size="md"
      >
        <ReadinessCards />
      </PageSection>

      <PhotoSection scene="vehicle" side="left">
        <SectionHead title="Four rules before you spend" size="md" />
        <ol className="mt-8 border-t border-slate-300">
          {startSmartReadinessRules.map((rule, index) => (
            <li
              key={rule}
              className="grid grid-cols-[3rem_1fr] gap-5 border-b border-slate-300 py-6 text-base leading-relaxed text-slate-800 md:text-lg"
            >
              <span
                className="font-[family-name:var(--font-display)] text-3xl leading-none font-semibold text-[#0f5fa8]"
                aria-hidden
              >
                {index + 1}
              </span>
              {rule}
            </li>
          ))}
        </ol>
      </PhotoSection>

      <PageSection
        id="start-smart-lead-paths"
        tone="soft"
        title="Ready for the next step?"
        lead="Learn online at your own pace, get on the tools at a workshop, or ask CARSI for guidance."
      >
        <LeadPathCards items={startSmartLeadPaths} />
      </PageSection>

      <HomeFaqSection
        faqs={startSmartHubFaqs}
        title="Questions before you start"
        lead="Who the pathway is for, and what online learning can and can't do for you."
      />

      <PageSection
        title="Where this guidance comes from"
        lead="Online learning supports competence. Local legal, insurance and certification requirements still need to be checked where you work."
        size="md"
      >
        <SourceList sources={HUB_SOURCES} />
      </PageSection>

      <PlatformContextualNext current={startSmartBasePath} />
      <HomeFinalCtaSection
        scene="stone-floor"
        title="Learn it before you buy it"
        body="Start a course tonight and make the equipment decision with the knowledge behind it."
      />
    </>
  );
}

export function StartSmartDetail({ page, siteUrl }: { page: StartSmartPage; siteUrl: string }) {
  const canonical = `${siteUrl}${startSmartBasePath}/${page.slug}`;
  const breadcrumbs = [
    { name: 'CARSI', url: siteUrl },
    { name: 'Start Smart', url: `${siteUrl}${startSmartBasePath}` },
    { name: page.shortTitle, url: canonical },
  ];
  const relatedPages = startSmartPages.filter((item) => item.slug !== page.slug).slice(0, 4);
  const pageFaqs = getStartSmartPageFaqs(page);
  const photos = guideScenes(page.slug);

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <FAQSchema questions={pageFaqs} />

      <PageHero
        scene={photos.scene}
        inset={photos.inset}
        title={page.title}
        lead={page.description}
        actions={
          <>
            <Link href={page.cta.href} className={BUTTON_WHITE}>
              {page.cta.label}
            </Link>
            <Link href={startSmartBasePath} className={BUTTON_ON_DARK}>
              All Start Smart guides
            </Link>
          </>
        }
      />

      <PageSection>
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-20">
          <p className="font-[family-name:var(--font-display)] text-[1.75rem] leading-[1.25] font-semibold tracking-[-0.02em] text-slate-950 md:text-[2.4rem]">
            {page.directAnswer}
          </p>
          <dl className="space-y-6 text-base leading-relaxed">
            <div>
              <dt className="font-semibold text-slate-950">Who it&apos;s for</dt>
              <dd className="mt-1 text-slate-600">{page.audience}</dd>
            </div>
            <div>
              <dt className="font-semibold text-slate-950">What you&apos;ll come away with</dt>
              <dd className="mt-1 text-slate-600">{page.outcome}</dd>
            </div>
          </dl>
        </div>
      </PageSection>

      <PageSection tone="soft">
        <div className="grid gap-5 lg:grid-cols-2">
          {[
            { title: 'What to learn first', items: page.learnFirst },
            { title: 'Mistakes to avoid', items: page.risks },
          ].map(({ title, items }) => (
            <div key={title} className={`${PANEL_WHITE} md:p-12`}>
              <h2 className="font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.02em] text-slate-950 md:text-4xl">
                {title}
              </h2>
              <ul className="mt-7 border-t border-slate-200">
                {items.map((item) => (
                  <li
                    key={item}
                    className="border-b border-slate-200 py-4 text-base leading-relaxed text-slate-700"
                  >
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </PageSection>

      <PageSection
        id="equipment-service-chemicals-training"
        title="How it fits with equipment, service, chemicals and training"
        lead="Each of these should change something you decide before you move forward."
        size="md"
      >
        <div className="grid gap-5 md:grid-cols-2">
          {getStartSmartOperatingConnections(page.slug).map((connection) => (
            <article key={connection.pillar} className={PANEL_SOFT}>
              <h3 className={PANEL_TITLE}>{connection.pillar}</h3>
              <p className={`mt-3 ${PANEL_BODY}`}>{connection.impact}</p>
              <dl className="mt-6 space-y-4 border-t border-slate-300 pt-5 text-[15px] leading-relaxed">
                <div>
                  <dt className="font-semibold text-slate-950">Decide</dt>
                  <dd className="mt-1 text-slate-600">{connection.decision}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-slate-950">Keep a record of</dt>
                  <dd className="mt-1 text-slate-600">{connection.evidence}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>
      </PageSection>

      <PhotoSection tone="blue" scene={photos.steps} side="left">
        <SectionHead title="What to do next, in order" size="md" />
        <ol className="mt-8 border-t border-[#b9d3ee]">
          {page.actionSteps.map((step, index) => (
            <li
              key={step}
              className="grid grid-cols-[3rem_1fr] gap-5 border-b border-[#b9d3ee] py-6 text-base leading-relaxed text-slate-800 md:text-lg"
            >
              <span
                className="font-[family-name:var(--font-display)] text-3xl leading-none font-semibold text-[#0f5fa8]"
                aria-hidden
              >
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </PhotoSection>

      <HomeFaqSection
        faqs={pageFaqs}
        title="Common questions"
        lead="If your situation is different, ask CARSI before you spend."
      />

      <PageSection tone="soft" title="Ways CARSI can help">
        <LeadPathCards items={getStartSmartLeadPathsForPage(page.slug)} />
      </PageSection>

      <PageSection title="Where this guidance comes from" size="md">
        <SourceList sources={page.sources} />
      </PageSection>

      <PageSection tone="soft" title="Other Start Smart guides">
        <PhotoCards
          columns={4}
          items={relatedPages.map((related) => ({
            href: `${startSmartBasePath}/${related.slug}`,
            title: related.shortTitle,
            photo: getPageScene(guideScenes(related.slug).scene),
          }))}
        />
      </PageSection>

      <HomeFinalCtaSection
        scene="drying-office"
        title={page.cta.title}
        body={page.cta.body}
        primary={{ label: page.cta.label, href: page.cta.href }}
        secondary={{ label: 'All Start Smart guides', href: startSmartBasePath }}
      />
    </>
  );
}
