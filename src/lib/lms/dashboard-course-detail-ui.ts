/** Dashboard course detail (signed-in catalogue) — light, full-width layout tokens. */
export const courseDetail = {
  page: 'learner-home -mx-4 w-[calc(100%+2rem)] min-w-0 pb-16 sm:-mx-6 sm:w-[calc(100%+3rem)] lg:-mx-10 lg:w-[calc(100%+5rem)]',
  hero: 'relative overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-sky-50/40 to-indigo-50/30 p-6 shadow-[0_12px_40px_-20px_rgba(14,116,184,0.2)] sm:p-8 lg:p-10',
  heroAccent:
    'pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#2490ed] via-sky-400 to-indigo-400',
  section: 'rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-8 lg:p-9',
  sectionTitle: 'text-lg font-semibold tracking-tight text-slate-900 sm:text-xl',
  statPill:
    'inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm',
  asideCard:
    'rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_12px_36px_-18px_rgba(15,23,42,0.12)] ring-1 ring-slate-900/[0.03]',
  includedBadge:
    'inline-flex items-center rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200/80',
  moduleCard:
    'overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/50 shadow-sm transition hover:border-sky-200/80 hover:shadow-md',
  lessonRow:
    'flex items-start gap-3 border-t border-slate-100 px-4 py-3 text-sm first:border-t-0 sm:px-5',
} as const;
