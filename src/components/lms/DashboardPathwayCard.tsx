import { ArrowRight, Route } from 'lucide-react';
import Link from 'next/link';

import { publicPathwayTarget } from '@/lib/iicrc-discipline-display';
import { dashPathways } from '@/lib/lms/dashboard-pathways-ui';
import type { DashboardPathwayCatalogItem } from '@/lib/server/dashboard-pathways-data';
import type { PathwayProgressRow } from '@/lib/server/pathway-progress';

function ProgressRing({ percent, id }: { percent: number; id: string }) {
  const pct = Math.min(100, Math.max(0, Math.round(percent)));
  const size = 72;
  const stroke = 6;
  const r = (size - stroke * 2) / 2;
  const circ = 2 * Math.PI * r;
  const mid = size / 2;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden
      >
        <circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth={stroke}
        />
        <circle
          cx={mid}
          cy={mid}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ - (pct / 100) * circ}
        />
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="100%" stopColor="#2490ed" />
          </linearGradient>
        </defs>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-white tabular-nums">
        {pct}%
      </span>
    </div>
  );
}

function PathwayMeta({
  courseCount,
  hours,
  completed,
  total,
}: {
  courseCount: number;
  hours: number | null;
  completed: number | null;
  total: number | null;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-sky-100/90">
        {courseCount} course{courseCount !== 1 ? 's' : ''}
      </span>
      {hours != null ? (
        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-sky-100/90">
          ~{hours}h
        </span>
      ) : null}
      {completed != null && total != null ? (
        <span className="rounded-full border border-sky-300/20 bg-sky-400/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-100">
          {completed}/{total} complete
        </span>
      ) : null}
    </div>
  );
}

type Props = {
  pathway: DashboardPathwayCatalogItem;
  progress?: PathwayProgressRow | null;
};

export function DashboardPathwayCard({ pathway, progress }: Props) {
  const hours =
    pathway.estimated_hours != null && Number.isFinite(pathway.estimated_hours)
      ? pathway.estimated_hours
      : null;
  const hasProgress = progress && progress.courses_total > 0;
  const ringId = `pathway-ring-${pathway.id.slice(0, 8)}`;

  return (
    <Link
      href={`/pathways/${encodeURIComponent(pathway.slug)}`}
      className={`${dashPathways.surface} group flex h-full min-h-[12rem] flex-col transition hover:ring-1 hover:ring-sky-300/25`}
    >
      <div className="flex flex-1 flex-col gap-4 p-6 sm:flex-row sm:items-start sm:gap-5 sm:p-7">
        {hasProgress ? (
          <ProgressRing percent={progress.progress_percent} id={ringId} />
        ) : (
          <span
            className={`inline-flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-2xl ${dashPathways.inset} text-sky-300`}
          >
            <Route className="h-7 w-7" aria-hidden />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <PathwayMeta
            courseCount={pathway.course_count}
            hours={hours}
            completed={hasProgress ? progress.courses_completed : null}
            total={hasProgress ? progress.courses_total : null}
          />
          <h3 className={`mt-3 text-[1.15rem] leading-snug ${dashPathways.heading}`}>
            {pathway.title}
          </h3>
          {pathway.description ? (
            <p className={`mt-2 line-clamp-3 text-[14px] leading-relaxed ${dashPathways.muted}`}>
              {pathway.description}
            </p>
          ) : null}
          {publicPathwayTarget(pathway.target_certification) ? (
            <p className={`mt-3 text-[12px] ${dashPathways.muted}`}>
              {publicPathwayTarget(pathway.target_certification)}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-white/10 px-6 py-4 sm:px-7">
        <span className={`text-[13px] ${dashPathways.muted}`}>
          {hasProgress && progress.progress_percent >= 100
            ? 'Pathway complete'
            : hasProgress
              ? 'Continue pathway'
              : 'View pathway'}
        </span>
        <span className={dashPathways.linkCta}>
          Open
          <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden />
        </span>
      </div>
    </Link>
  );
}
