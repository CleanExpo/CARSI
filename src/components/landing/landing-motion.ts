/**
 * Landing-page motion language: one set of timings so every section reveals the same way.
 *
 * Rules:
 * - Reveals animate only opacity and transform, so they never move layout (no CLS).
 * - Everything rises vertically by one of two distances; nothing slides in sideways.
 * - A section reveals as one orchestrated moment: header first, then its content, with a
 *   capped stagger so long lists never make the reader wait.
 * - `once: true` everywhere: content never re-hides on scroll-back.
 * - Reduced motion: callers pass `useReducedMotion()` into `revealInitial`, which returns
 *   `false` (render in the final state, no animation).
 */
import type { Transition, Variants } from 'framer-motion';

/** Expo-style ease-out shared by tweens (path draws, bars, scaleX/Y fills). */
export const LANDING_EASE = [0.22, 1, 0.36, 1] as const;

/** The page's spring: settles in ~0.6s with no visible overshoot. */
export const LANDING_SPRING = {
  type: 'spring',
  stiffness: 120,
  damping: 22,
  mass: 0.9,
} as const satisfies Transition;

/** Heavier spring for large framed panels (certificate, boarding pass, sector detail). */
export const LANDING_SPRING_HEAVY = {
  ...LANDING_SPRING,
  stiffness: 90,
} as const satisfies Transition;

/** Travel distances in px. `sm` for rows, chips and text; `md` for cards and panels. */
export const REVEAL_DISTANCE = { sm: 12, md: 20 } as const;

/**
 * Trigger when the element's top passes ~90% of the viewport height. Margin-based (not
 * `amount`) so tall elements on short phones still trigger reliably.
 */
export const LANDING_VIEWPORT = { once: true, margin: '0px 0px -10% 0px' } as const;

/** Stagger step and cap (seconds). The cap keeps a 13-item list under half a second. */
export const STAGGER_STEP = 0.06;
export const STAGGER_MAX = 0.36;

export function staggerDelay(index: number, base = 0): number {
  return base + Math.min(index * STAGGER_STEP, STAGGER_MAX);
}

type Distance = keyof typeof REVEAL_DISTANCE;

/** Initial state for a rise-in reveal, or `false` under reduced motion. */
export function revealInitial(
  reduceMotion: boolean | null,
  distance: Distance = 'sm',
  opts: { depth?: boolean } = {}
) {
  if (reduceMotion) return false as const;
  return {
    opacity: 0,
    y: REVEAL_DISTANCE[distance],
    ...(opts.depth ? { scale: 0.985 } : {}),
  };
}

/** Final state paired with `revealInitial`. */
export const REVEAL_VISIBLE = { opacity: 1, y: 0, scale: 1 } as const;

/** Spring with a staggered delay. */
export function revealTransition(index = 0, base = 0): Transition {
  return { ...LANDING_SPRING, delay: staggerDelay(index, base) };
}

/**
 * Parent/child variants for lists whose children may sit outside the viewport (e.g. a
 * horizontally scrolling rail on mobile): the parent's visibility drives every child.
 */
export function staggerListVariants(reduceMotion: boolean | null): {
  list: Variants;
  item: Variants;
} {
  if (reduceMotion) {
    return { list: { hidden: {}, visible: {} }, item: { hidden: {}, visible: {} } };
  }
  return {
    list: {
      hidden: {},
      visible: { transition: { staggerChildren: STAGGER_STEP / 1.5, delayChildren: 0.05 } },
    },
    item: {
      hidden: { opacity: 0, y: REVEAL_DISTANCE.sm },
      visible: { opacity: 1, y: 0, transition: LANDING_SPRING },
    },
  };
}
