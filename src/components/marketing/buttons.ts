/** Button shapes for the public pages. Amber is for the home hero only; everywhere else the main action is blue. */
const BASE =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-7 text-sm font-semibold transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none';

export const BUTTON_AMBER = `${BASE} bg-[#ffb224] text-[#071426] hover:bg-[#ffc452] focus-visible:ring-[#ffb224] focus-visible:ring-offset-[#071426]`;
export const BUTTON_ON_DARK = `${BASE} border border-white/35 text-white hover:border-white hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-[#071426]`;
export const BUTTON_BLUE = `${BASE} bg-[#146fc2] text-white hover:bg-[#0f5fa8] focus-visible:ring-[#146fc2]`;
export const BUTTON_OUTLINE = `${BASE} border border-slate-300 bg-white text-slate-900 hover:border-[#146fc2] hover:text-[#146fc2] focus-visible:ring-[#146fc2]`;

/** The main action on a brand-blue ground. */
export const BUTTON_WHITE = `${BASE} bg-white text-[#0f5fa8] hover:bg-[#eef5fd] focus-visible:ring-white focus-visible:ring-offset-[#146fc2]`;

/** Section heading, one size up from LANDING_DISPLAY_H2_CLASS. Colour is set by the section. */
export const DISPLAY_XL =
  'font-[family-name:var(--font-display)] text-[2.3rem] leading-[1.04] font-semibold tracking-[-0.03em] text-balance md:text-[3.9rem]';
