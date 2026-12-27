import { useId } from 'react';

import { cn } from '@/lib/utils';

const RING = 18;
const CIRC = 2 * Math.PI * RING;

function ProgressRing({
  offset,
  size,
  strokeMuted,
  gradientId,
}: {
  offset: number;
  size: number;
  strokeMuted: string;
  gradientId: string;
}) {
  const cx = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={cx} cy={cx} r={RING} fill="none" stroke={strokeMuted} strokeWidth="4" />
      <circle
        cx={cx}
        cy={cx}
        r={RING}
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={CIRC}
        strokeDashoffset={offset}
        className="transition-[stroke-dashoffset] duration-500 ease-out"
      />
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2={size} y2={size}>
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="100%" stopColor="#2490ed" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function LearnerCourseProgress({
  percent,
  done,
  total,
  variant = 'default',
}: {
  percent: number;
  done: number;
  total: number;
  variant?: 'default' | 'compact' | 'ring';
}) {
  const pct = Math.min(100, Math.max(0, Math.round(percent)));
  const offset = CIRC - (pct / 100) * CIRC;
  const gradientId = useId().replace(/:/g, '');

  if (variant === 'ring') {
    return (
      <div
        className="relative h-11 w-11 shrink-0"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Course progress"
      >
        <ProgressRing
          gradientId={gradientId}
          offset={offset}
          size={44}
          strokeMuted="rgba(148,163,184,0.35)"
        />
        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-slate-700 tabular-nums">
          {pct}%
        </span>
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div
        className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 px-3 py-2"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-label="Course progress"
      >
        <ProgressRingWithLabel
          gradientId={gradientId}
          progress={{ offset, size: 48, strokeMuted: 'rgba(148,163,184,0.35)' }}
          pct={pct}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">
            {pct === 100 ? 'Course complete' : `${pct}% complete`}
          </p>
          <p className="text-xs text-slate-500">
            {done} of {total} lesson{total === 1 ? '' : 's'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="learner-home-surface learner-home-card flex items-center gap-3 rounded-2xl px-3 py-2.5"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label="Course progress"
    >
      <ProgressRingWithLabel
        gradientId={gradientId}
        progress={{ offset, size: 56, strokeMuted: 'rgba(255,255,255,0.12)' }}
        pct={pct}
        labelClass="text-[11px] font-semibold text-white"
      />
      <div className="min-w-0 sm:w-44">
        <p className="text-sm font-semibold text-white">
          {pct === 100 ? 'Course complete' : 'In progress'}
        </p>
        <p className="mt-0.5 text-xs text-slate-300/80">
          {done} of {total} lesson{total === 1 ? '' : 's'}
        </p>
        <div className="learner-home-bar mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
          <i
            className="block h-full rounded-full bg-gradient-to-r from-sky-300 to-[#2490ed] transition-[width] duration-500 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function ProgressRingWithLabel({
  gradientId,
  progress,
  pct,
  labelClass = 'text-[10px] font-semibold text-slate-700 tabular-nums',
}: {
  gradientId: string;
  progress: { offset: number; size: number; strokeMuted: string };
  pct: number;
  labelClass?: string;
}) {
  return (
    <div className="relative shrink-0" style={{ width: progress.size, height: progress.size }}>
      <ProgressRing {...progress} gradientId={gradientId} />
      <span className={cn('absolute inset-0 flex items-center justify-center', labelClass)}>{pct}%</span>
    </div>
  );
}