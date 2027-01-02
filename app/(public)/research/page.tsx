import type { Metadata } from 'next';
import Link from 'next/link';

import {
  COMMUNITY_CARD_CLASS,
  CommunityHubShell,
} from '@/components/marketing/hub/CommunityHubShell';
import { HubCategoryPills, HubEmptyState } from '@/components/marketing/hub/HubUi';
import { BreadcrumbSchema } from '@/components/seo';
import { getBackendOrigin, getPublicSiteUrl } from '@/lib/env/public-url';
import { OG_IMAGES } from '@/lib/seo/og-image';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

const siteUrl = getPublicSiteUrl();

export const metadata: Metadata = {
  title: 'Research Articles | CARSI Industry Hub',
  description:
    'Research articles on water damage restoration, indoor environments, HVAC, flooring, and related Australian industries.',
  keywords: [
    'restoration research',
    'water damage articles',
    'indoor environment research',
    'HVAC industry',
    'flooring industry Australia',
    'CARSI research hub',
  ],
  openGraph: {
    ...OG_LOCALE_FIELDS,
    images: OG_IMAGES,
    title: 'Research Articles | CARSI Industry Hub',
    description:
      'Research articles on the Australian restoration, indoor environment, and HVAC industries.',
    type: 'website',
    url: `${siteUrl}/research`,
  },
  alternates: { canonical: `${siteUrl}/research` },
};

const BACKEND_URL = getBackendOrigin();

const CATEGORIES = [
  'Water Damage',
  'Mould & Remediation',
  'Fire Restoration',
  'Indoor Air Quality',
  'HVAC',
  'Flooring',
  'Building & Construction',
  'Insurance & Claims',
  'Standards & Compliance',
  'Technology',
];

interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  category: string | null;
  tags: string[];
  author_name: string | null;
  status: string;
  published_at: string | null;
  view_count: number;
  created_at: string;
}

interface ArticleListResponse {
  data: ArticleSummary[];
  total: number;
  limit: number;
  offset: number;
}

async function getArticles(category?: string): Promise<ArticleListResponse> {
  try {
    const params = new URLSearchParams({ limit: '20', offset: '0' });
    if (category) params.set('category', category);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${BACKEND_URL}/api/articles?${params}`, {
      next: { revalidate: 300 },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return { data: [], total: 0, limit: 20, offset: 0 };
    return res.json();
  } catch {
    return { data: [], total: 0, limit: 20, offset: 0 };
  }
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function ArticleCard({ article }: { article: ArticleSummary }) {
  return (
    <Link href={`/research/${article.slug}`} className={`gap-3 ${COMMUNITY_CARD_CLASS}`}>
      {article.category && (
        <span className="text-sm font-semibold text-[#146fc2]">{article.category}</span>
      )}
      <h2 className="font-[family-name:var(--font-display)] text-xl leading-snug font-semibold tracking-[-0.01em] text-slate-950 transition-colors group-hover:text-[#146fc2]">
        {article.title}
      </h2>
      {article.excerpt && (
        <p className="line-clamp-3 text-[15px] leading-relaxed text-slate-600">{article.excerpt}</p>
      )}
      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
        {article.author_name && <span>By {article.author_name}</span>}
        {article.published_at && <span>{formatDate(article.published_at)}</span>}
        {article.view_count > 0 && <span>{article.view_count.toLocaleString('en-AU')} views</span>}
      </div>
      {article.tags.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {article.tags.slice(0, 4).map((tag) => (
            <span key={tag} className="text-sm text-slate-600">
              #{tag}
            </span>
          ))}
        </div>
      )}
    </Link>
  );
}

export default async function ResearchPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const { data: articles, total } = await getArticles(category);

  // An empty list (no articles yet, or the API was down or timed out) backs no claim about
  // sourcing or authorship, so the hero says only what is coming.
  const hasArticles = articles.length > 0;

  const breadcrumbs = [
    { name: 'Home', url: siteUrl },
    { name: 'Research', url: `${siteUrl}/research` },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />

      <CommunityHubShell
        current="/research"
        scene="moisture-map"
        inset="slab-test"
        title="Research Articles"
        description={
          hasArticles
            ? 'Research articles on water damage restoration, indoor environments, HVAC, flooring, and related Australian industries.'
            : 'Research articles on water damage restoration, indoor environments, HVAC, flooring, and related Australian industries are on their way.'
        }
        stats={
          hasArticles
            ? [
                { value: String(total), label: 'Articles' },
                { value: 'Free', label: 'To read' },
              ]
            : undefined
        }
      >
        <div className="mb-10">
          <HubCategoryPills
            basePath="/research"
            categories={CATEGORIES}
            activeCategory={category}
          />
        </div>

        {hasArticles ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {articles.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        ) : (
          <HubEmptyState
            title={category ? `Nothing in ${category} yet` : 'The first articles are on their way'}
            action={{ href: '/submit/article', label: 'Submit an article' }}
          >
            If you have written up a job, a method or a finding the trade could use, send it in.
            Every submission is reviewed before it is published.
          </HubEmptyState>
        )}
      </CommunityHubShell>
    </>
  );
}
