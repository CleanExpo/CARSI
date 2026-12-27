/** Shared surfaces for the premium learner workspace (light dashboard shell). */
export const learnWs = {
  page: 'learn-workspace relative w-full min-w-0 pb-20 xl:pb-0',
  chrome:
    'rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-[0_8px_30px_-12px_rgba(15,23,42,0.1)] sm:p-5',
  checkpoint:
    'flex flex-wrap items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-2.5 text-sm text-slate-700 sm:gap-3 sm:px-4',
  mainGrid:
    'flex min-h-0 w-full max-w-none flex-col gap-6 xl:flex-row xl:items-start xl:gap-6 2xl:gap-8',
  sidebarSticky:
    'flex w-full shrink-0 flex-col gap-3 xl:sticky xl:top-4 xl:max-h-[calc(100dvh-6rem)] xl:min-h-0 xl:w-[min(100%,19.5rem)] xl:self-start 2xl:w-80',
  sidebar:
    'flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_8px_30px_-12px_rgba(15,23,42,0.08)]',
  sidebarHeader: 'shrink-0 border-b border-slate-100 px-4 py-3.5 sm:px-5',
  sidebarScroll: 'min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-2 py-2 sm:px-3',
  lessonColumn: 'min-w-0 w-full flex-1',
  lessonCard:
    'relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_16px_48px_-24px_rgba(14,116,184,0.2)] ring-1 ring-slate-900/[0.03]',
  lessonCardAccent:
    'pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#2490ed] via-sky-400 to-indigo-400',
  lessonBody: 'w-full px-6 py-9 sm:px-10 sm:py-11 lg:px-14 lg:py-12 xl:px-16 xl:py-14',
  lessonBodyStack: 'mx-auto w-full max-w-none space-y-10',
  lessonHeader:
    'relative border-b border-slate-200/80 bg-gradient-to-br from-slate-50 via-white to-sky-50/30 px-6 py-7 sm:px-10 sm:py-9 lg:px-14 lg:py-10 xl:px-16',
  articleProse:
    'learn-article-full course-article-body course-article-body--light w-full max-w-none text-left text-[17px] leading-[1.82] text-slate-800 sm:text-[18px] sm:leading-[1.86] lg:text-[18.5px]',
  resourcesSection: 'w-full space-y-8 border-t border-slate-100 pt-10',
  eyebrow: 'text-[11px] font-semibold tracking-[0.16em] text-[#146fc2] uppercase',
  moduleEyebrow: 'text-[10px] font-semibold tracking-[0.14em] text-slate-400 uppercase',
  notesCard: 'mt-8 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm',
  footerDock:
    'lesson-footer-nav mt-8 rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-[0_8px_28px_-14px_rgba(15,23,42,0.12)] sm:p-5',
  mobileBar:
    'fixed inset-x-0 bottom-0 z-40 flex items-center gap-2 border-t border-slate-200/90 bg-white/95 px-3 py-2.5 shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.15)] backdrop-blur-md sm:px-4 xl:hidden',
} as const;

export const learnWsNav = {
  moduleBtn:
    'flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-slate-50',
  moduleBtnActive: 'bg-sky-50/80 ring-1 ring-sky-200/60',
  lessonBtn:
    'flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] leading-snug transition-colors',
  lessonBtnActive: 'bg-[#146fc2]/10 font-medium text-[#0f5fa8] ring-1 ring-[#146fc2]/20',
  lessonBtnIdle: 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
  toggle:
    'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-700',
} as const;
