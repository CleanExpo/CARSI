import { ArrowUpRight } from 'lucide-react';

import { PANEL_SOFT, PANEL_TITLE, PANEL_WHITE } from '@/components/marketing/page/PageSection';

export interface PodcastShowData {
  id: string;
  name: string;
  host: string | null;
  description: string | null;
  spotify_url: string | null;
  apple_podcasts_url: string | null;
  youtube_url: string | null;
  amazon_music_url: string | null;
  website_url: string | null;
  episode_count: number | null;
  latest_episode_date: string | null;
  industry_categories: string[];
  country: string;
  featured: boolean;
}

function formatEpisodeDate(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const days = Math.floor(diff / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  if (days < 30) return `${Math.floor(days / 7)} weeks ago`;
  return date.toLocaleDateString('en-AU', { month: 'short', year: 'numeric' });
}

function PlatformLinks({ show }: { show: PodcastShowData }) {
  const links = [
    show.spotify_url && { label: 'Spotify', href: show.spotify_url },
    show.apple_podcasts_url && { label: 'Apple', href: show.apple_podcasts_url },
    show.youtube_url && { label: 'YouTube', href: show.youtube_url },
    show.amazon_music_url && { label: 'Amazon', href: show.amazon_music_url },
    show.website_url && { label: 'Website', href: show.website_url },
  ].filter(Boolean) as { label: string; href: string }[];

  if (links.length === 0) return null;

  return (
    <div className="mt-auto flex flex-wrap gap-x-5 pt-4">
      {links.map((link) => (
        <a
          key={link.label}
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${show.name} on ${link.label}`}
          className="inline-flex min-h-11 items-center gap-1 font-semibold text-[#146fc2] underline-offset-4 hover:underline"
        >
          {link.label}
          <ArrowUpRight className="h-4 w-4" aria-hidden />
        </a>
      ))}
    </div>
  );
}

function episodeLine(show: PodcastShowData): string {
  const latest = formatEpisodeDate(show.latest_episode_date);
  return [
    show.episode_count != null ? `${show.episode_count} episodes` : null,
    latest ? `latest: ${latest}` : null,
  ]
    .filter(Boolean)
    .join(', ');
}

export function PodcastCarsiHero({ show }: { show: PodcastShowData }) {
  return (
    <div className={`${PANEL_SOFT} md:p-14`}>
      <h3 className={`md:text-5xl ${PANEL_TITLE}`}>{show.name}</h3>
      {show.host ? <p className="mt-3 text-lg text-slate-600">Hosted by {show.host}</p> : null}
      {show.description ? (
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-slate-600 md:text-lg">
          {show.description}
        </p>
      ) : null}
      <p className="mt-4 text-[15px] text-slate-600">{episodeLine(show)}</p>
      <PlatformLinks show={show} />
    </div>
  );
}

export function PodcastShowCard({ show }: { show: PodcastShowData }) {
  return (
    <article className={`flex h-full flex-col ${PANEL_WHITE}`}>
      <h3 className={PANEL_TITLE}>{show.name}</h3>
      <p className="mt-2 text-[15px] text-slate-600">
        {[show.host, show.country].filter(Boolean).join(', ')}
      </p>
      {show.description ? (
        <p className="mt-4 line-clamp-3 text-[15px] leading-relaxed text-slate-600">
          {show.description}
        </p>
      ) : null}
      <p className="mt-4 text-sm text-slate-600">{episodeLine(show)}</p>
      {show.industry_categories.length > 0 ? (
        <p className="mt-2 text-sm text-slate-600">
          {show.industry_categories.slice(0, 3).join(', ')}
        </p>
      ) : null}
      <PlatformLinks show={show} />
    </article>
  );
}
