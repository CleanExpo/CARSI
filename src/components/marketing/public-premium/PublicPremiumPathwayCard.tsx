import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

import { publicPathwayTarget } from '@/lib/iicrc-discipline-display';

type PathwayShape = {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  iicrc_discipline?: string | null;
  target_certification?: string | null;
  estimated_hours?: number | string | null;
};

const accentFromIndex = (i: number) => {
  const palettes = [
    'from-[#146fc2]/12 via-white to-sky-50/80',
    'from-indigo-500/10 via-white to-violet-50/70',
    'from-emerald-500/10 via-white to-teal-50/70',
    'from-amber-500/10 via-white to-orange-50/60',
  ] as const;
  return palettes[i % palettes.length];
};

export function PublicPremiumPathwayCard({
  pathway,
  courseCount,
  index = 0,
}: {
  pathway: PathwayShape;
  courseCount?: number;
  index?: number;
}) {
  const hours =
    pathway.estimated_hours !== null && pathway.estimated_hours !== undefined
      ? parseFloat(String(pathway.estimated_hours))
      : null;
  const target = publicPathwayTarget(pathway.target_certification);

  return (
    <Link
      href={`/pathways/${pathway.slug}`}
      className={`group relative flex h-full min-h-[240px] flex-col overflow-hidden rounded-[1.35rem] border border-slate-200/80 bg-gradient-to-br ${accentFromIndex(index)} p-7 shadow-[0_20px_50px_-28px_rgba(15,23,42,0.22)] transition duration-300 hover:-translate-y-0.5 hover:border-[#2490ed]/40 hover:shadow-[0_28px_60px_-28px_rgba(20,111,194,0.35)]`}
    >
      <div className="flex flex-wrap items-center gap-2">
        {typeof courseCount === 'number' ? (
          <span className="rounded-full border border-slate-200/90 bg-white/80 px-3 py-1 text-[11px] font-semibold tracking-wide text-slate-600 uppercase">
            {courseCount} course{courseCount !== 1 ? 's' : ''}
          </span>
        ) : null}
        {hours !== null && Number.isFinite(hours) ? (
          <span className="rounded-full border border-slate-200/90 bg-white/80 px-3 py-1 text-[11px] font-medium text-slate-600">
            ~{hours}h study
          </span>
        ) : null}
      </div>
      <h3 className="mt-5 font-[family-name:var(--font-display)] text-[1.35rem] leading-snug font-semibold tracking-[-0.02em] text-slate-950 group-hover:text-[#146fc2]">
        {pathway.title}
      </h3>
      {pathway.description ? (
        <p className="mt-3 line-clamp-4 flex-1 text-[15px] leading-relaxed text-slate-600">
          {pathway.description}
        </p>
      ) : (
        <p className="mt-3 flex-1 text-[15px] leading-relaxed text-slate-500">
          Open this path to see the recommended course order and outcomes.
        </p>
      )}
      <div className="mt-6 flex items-end justify-between gap-4 border-t border-slate-200/60 pt-5">
        {target ? <p className="text-xs leading-relaxed text-slate-500">{target}</p> : <span />}
        <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-[#146fc2]">
          View path
          <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </div>
    </Link>
  );
}