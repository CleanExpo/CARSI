/** Shared layout tokens for the signed-in pathways hub (full-width learner home). */
export const dashPathways = {
  main: 'learner-home -mx-4 w-[calc(100%+2rem)] min-w-0 px-4 pb-16 text-slate-900 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:-mx-10 lg:w-[calc(100%+5rem)] lg:px-10',
  surface: 'learner-home-surface learner-home-card overflow-hidden rounded-[1.25rem]',
  inset: 'learner-home-inset',
  kicker:
    'bg-gradient-to-r from-sky-200 via-cyan-200 to-indigo-200 bg-clip-text text-[11px] font-semibold tracking-[0.2em] text-transparent uppercase',
  heading: 'font-semibold tracking-[-0.02em] text-white',
  muted: 'text-slate-300/80',
  btn: 'inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-white via-sky-50 to-white px-5 py-2.5 text-[13px] font-semibold text-slate-950 shadow-[0_10px_28px_-10px_rgba(56,189,248,0.8)] transition hover:from-sky-50 hover:to-white',
  btnGhost:
    'inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-[13px] font-semibold text-sky-100 transition hover:border-sky-200/40 hover:bg-white/10',
  linkCta:
    'inline-flex items-center gap-1.5 text-[14px] font-semibold text-sky-200 transition hover:text-white',
} as const;
