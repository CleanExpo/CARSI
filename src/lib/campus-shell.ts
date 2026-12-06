import { cn } from '@/lib/utils';

/**
 * Shared chrome for authenticated CARSI surfaces (LMS shell, learner home layout).
 * Public marketing uses {@link @/components/landing/public-shell-width} instead — darker or
 * light editorial chrome is intentional; these tokens keep the app shell coherent.
 *
 * Colours align with `app/globals.css` campus variables (`--text-accent`, `--bg-elevated`).
 */

/** Sidebar / mobile drawer brand line — pairs with marketing `LANDING_EYEBROW_CLASS` on public pages. */
export const CAMPUS_SHELL_KICKER_CLASS =
  'text-[10px] font-semibold tracking-[0.2em] text-[#146fc2] uppercase';

export const CAMPUS_SHELL_SECTION_TITLE_CLASS =
  'text-[15px] font-semibold tracking-tight text-slate-950';

export const CAMPUS_SHELL_MUTED_CLASS = 'text-xs leading-snug text-slate-500';

/** WCAG-friendly focus ring — matches public nav and globals `:focus-visible` intent. */
export const CAMPUS_FOCUS_RING_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2490ed]/40 focus-visible:ring-offset-2 focus-visible:ring-offset-white';

const CAMPUS_NAV_LINK_BASE =
  'flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 motion-safe:active:scale-[0.99] motion-reduce:active:scale-100 min-h-[44px]';

const CAMPUS_NAV_LINK_ACTIVE = 'border-[#b8dbfb] bg-[#eef7ff] text-[#146fc2]';

const CAMPUS_NAV_LINK_INACTIVE =
  'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-950';

export function campusNavLinkClassName(active: boolean, extra?: string): string {
  return cn(
    CAMPUS_NAV_LINK_BASE,
    CAMPUS_FOCUS_RING_CLASS,
    active ? CAMPUS_NAV_LINK_ACTIVE : CAMPUS_NAV_LINK_INACTIVE,
    extra
  );
}

/** Icon button in mobile LMS header (menu, close). */
export const CAMPUS_ICON_BUTTON_CLASS = cn(
  'inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-700 transition-[background-color,color,transform] duration-150 hover:bg-slate-50 hover:text-slate-950 motion-safe:active:scale-95 motion-reduce:active:scale-100 min-h-[44px] min-w-[44px]',
  CAMPUS_FOCUS_RING_CLASS
);

export const CAMPUS_MOBILE_TAB_ACTIVE_CLASS = 'text-[#146fc2]';
export const CAMPUS_MOBILE_TAB_INACTIVE_CLASS = 'text-slate-500';

export const CAMPUS_ASIDE_CLASS =
  'z-10 hidden h-screen max-h-screen w-[min(100%,260px)] shrink-0 flex-col overflow-hidden overscroll-none border-r border-slate-200 bg-white shadow-[1px_0_0_rgba(15,23,42,0.04)] md:flex md:flex-col';

export const CAMPUS_SIDEBAR_HEADER_CLASS = 'shrink-0 border-b border-slate-200 px-4 py-5';

export const CAMPUS_SIDEBAR_SCROLL_CLASS =
  'min-h-0 flex-1 [scrollbar-gutter:stable] overflow-x-hidden overflow-y-auto overscroll-contain px-2 py-4';

export const CAMPUS_SIDEBAR_FOOTER_CLASS = 'shrink-0 border-t border-slate-200 px-2 py-3';

export const CAMPUS_SIDEBAR_DIVIDER_CLASS = 'my-3 border-t border-slate-200';

/** Active route marker — matches `--carsi-blue` in `app/globals.css`. */
export const CAMPUS_NAV_ACTIVE_DOT_CLASS = 'h-1.5 w-1.5 shrink-0 rounded-full bg-[#2490ed]';
