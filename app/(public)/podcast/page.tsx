import type { Metadata } from 'next';
import Link from 'next/link';

import {
  HubCategoryPills,
  HubEmptyState,
  HubSuggestBanner,
} from '@/components/marketing/hub/HubUi';
import { PageSection } from '@/components/marketing/page/PageSection';
import {
  PlatformContextualNext,
  PlatformPageHeroFromSurface,
} from '@/components/marketing/platform/PlatformPagePattern';
import {
  PodcastCarsiHero,
  PodcastShowCard,
  type PodcastShowData,
} from '@/components/marketing/podcast/PodcastShowCard';
import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { BreadcrumbSchema, PodcastSeriesSchema } from '@/components/seo';
import { getBackendOrigin, getPublicSiteUrl } from '@/lib/env/public-url';
import { OG_IMAGES } from '@/lib/seo/og-image';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

const siteUrl = getPublicSiteUrl();

export const metadata: Metadata = {
  title: 'Podcast Directory | CARSI Industry Hub',
  description:
    'Discover podcasts for Australian restoration, HVAC, mould remediation, indoor air quality, flooring, and pest control professionals. Curated by CARSI — including our own The Science of Property Restoration podcast.',
  keywords: [
    'restoration podcasts Australia',
    'HVAC podcast',
    'mould remediation podcast',
    'indoor air quality podcast',
    'carpet cleaning podcast',
    'pest control podcast',
    'IICRC podcast',
    'building restoration podcast',
    'property restoration podcast Australia',
    'CARSI podcast',
  ],
  openGraph: {
    ...OG_LOCALE_FIELDS,
    images: OG_IMAGES,
    title: 'Podcast Directory | CARSI Industry Hub',
    description:
      'Podcasts for Australian restoration, HVAC, flooring, and indoor environment professionals — curated by CARSI.',
    type: 'website',
    url: `${siteUrl}/podcast`,
  },
  alternates: { canonical: `${siteUrl}/podcast` },
};

const BACKEND_URL = getBackendOrigin();

const CATEGORIES = [
  'Restoration',
  'HVAC',
  'Flooring',
  'Indoor Air Quality',
  'Mould Remediation',
  'Water Damage',
  'Carpet & Upholstery Cleaning',
  'Pest Control',
  'Healthy Homes',
  'Insurance & Claims',
  'Asthma & Chronic Illness',
  'Building & Construction',
];

interface PodcastShow extends PodcastShowData {
  slug: string;
  rss_url: string | null;
  is_carsi_show: boolean;
}

interface PodcastListResponse {
  data: PodcastShow[];
  total: number;
  limit: number;
  offset: number;
  synced_at: string | null;
}

async function getPodcasts(category?: string, q?: string): Promise<PodcastListResponse> {
  try {
    const params = new URLSearchParams({ limit: '50', offset: '0' });
    if (category) params.set('category', category);
    if (q) params.set('q', q);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${BACKEND_URL}/api/podcasts?${params}`, {
      next: { revalidate: 3600 },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return { data: [], total: 0, limit: 50, offset: 0, synced_at: null };
    return res.json();
  } catch {
    return { data: [], total: 0, limit: 50, offset: 0, synced_at: null };
  }
}

export default async function PodcastPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const { category, q } = await searchParams;
  const { data: shows, total } = await getPodcasts(category, q);

  const carsiShow = shows.find((s) => s.is_carsi_show);
  const industryShows = shows.filter((s) => !s.is_carsi_show);

  const breadcrumbs = [
    { name: 'Home', url: siteUrl },
    { name: 'Podcast Directory', url: `${siteUrl}/podcast` },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      {carsiShow ? (
        <PodcastSeriesSchema
          name={carsiShow.name}
          description={carsiShow.description ?? undefined}
          url={`${siteUrl}/podcast`}
          author="CARSI"
          rssUrl={carsiShow.rss_url ?? undefined}
        />
      ) : null}
      {industryShows
        .filter((s) => s.featured && s.website_url)
        .map((s) => (
          <PodcastSeriesSchema
            key={s.id}
            name={s.name}
            description={s.description ?? undefined}
            url={s.website_url!}
            author={s.host ?? undefined}
            rssUrl={s.rss_url ?? undefined}
          />
        ))}

      <PlatformPageHeroFromSurface
        current="/podcast"
        scene="van"
        inset="supervisor"
        title="Podcast directory"
        stats={total > 0 ? [{ value: String(total), label: 'Shows listed' }] : undefined}
      />

      {carsiShow && !category && !q ? (
        <PageSection title="Our own show">
          <PodcastCarsiHero show={carsiShow} />
        </PageSection>
      ) : null}

      <PageSection
        tone="soft"
        title="Podcasts for restoration pros"
        lead="Pick a topic, or browse the full list."
      >
        <HubCategoryPills
          basePath="/podcast"
          categories={CATEGORIES}
          activeCategory={category}
          queryParams={{ q }}
        />
        {q ? (
          <p className="mt-5 text-base text-slate-600">
            Results for <span className="font-semibold text-slate-900">&quot;{q}&quot;</span>.{' '}
            <Link
              href={category ? `/podcast?category=${encodeURIComponent(category)}` : '/podcast'}
              className="font-semibold text-[#146fc2] underline underline-offset-4"
            >
              Clear search
            </Link>
          </p>
        ) : null}

        <div className="mt-10">
          {industryShows.length === 0 ? (
            <HubEmptyState
              title={category || q ? 'No podcasts match that' : 'No shows to list right now'}
              action={
                category || q
                  ? { href: '/podcast', label: 'See every show' }
                  : { href: '/submit/podcast', label: 'Submit a podcast' }
              }
            >
              {category || q
                ? 'Try a different topic or search term.'
                : 'Run or follow a good trade podcast? Send it in and it will be reviewed for the directory.'}
            </HubEmptyState>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {industryShows.map((show) => (
                <PodcastShowCard key={show.id} show={show} />
              ))}
            </div>
          )}
        </div>
        <HubSuggestBanner
          title="Know a podcast we should list?"
          description="Submit industry podcasts for review. It is free to list."
          href="/submit/podcast"
          ctaLabel="Submit podcast"
        />
      </PageSection>

      <PlatformContextualNext current="/podcast" />
      <HomeFinalCtaSection scene="whole-job" />
    </>
  );
}
