import { CAMPUS_FOCUS_RING_CLASS } from '@/lib/campus-shell';
import { cn } from '@/lib/utils';

/**
 * P3 interaction tokens — CSS-only feedback, honour `prefers-reduced-motion` via Tailwind
 * `motion-reduce:` / `motion-safe:` and globals.css learner-home + carsi-* utilities.
 */

/** Primary CTA on learner home / enrolled list (touch + keyboard). */
export const CARSi_LEARNER_BTN_PRIMARY = cn(
  'inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-white via-sky-50 to-white px-4 py-2 text-[13px] font-semibold text-slate-950 shadow-[0_10px_28px_-10px_rgba(56,189,248,0.8)]',
  'transition-[transform,box-shadow,background] duration-150 motion-safe:hover:from-sky-50 motion-safe:hover:to-white motion-safe:hover:shadow-[0_14px_32px_-10px_rgba(56,189,248,0.85)]',
  'motion-safe:active:scale-[0.98] motion-reduce:active:scale-100',
  CAMPUS_FOCUS_RING_CLASS
);

/** Secondary ghost CTA on learner surfaces. */
export const CARSi_LEARNER_BTN_GHOST = cn(
  'inline-flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-[13px] font-semibold text-sky-100',
  'transition-[transform,background,border-color] duration-150 motion-safe:hover:border-sky-200/40 motion-safe:hover:bg-white/10',
  'motion-safe:active:scale-[0.98] motion-reduce:active:scale-100',
  CAMPUS_FOCUS_RING_CLASS
);

/** Clickable learner home card link (journey panel, empty guidance). */
export const CARSi_LEARNER_CARD_LINK = cn(
  'transition-[border-color,background,transform] duration-150 motion-safe:hover:border-sky-300/40',
  'motion-safe:active:scale-[0.99] motion-reduce:active:scale-100',
  CAMPUS_FOCUS_RING_CLASS
);

/** Quiz / assessment result panel enter (pairs with `.carsi-quiz-result-enter` in globals.css). */
export const CARSi_QUIZ_RESULT_PANEL = 'carsi-quiz-result-enter';

/** Progress track — use on container; inner bar uses `learner-home-bar > i`. */
export const CARSi_PROGRESS_TRACK =
  'carsi-progress-track learner-home-bar h-2 overflow-hidden rounded-full bg-white/10';