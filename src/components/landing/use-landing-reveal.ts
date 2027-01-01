'use client';

import { useReducedMotion, type Variants } from 'framer-motion';
import { LANDING_EASE, LANDING_SPRING, LANDING_VIEWPORT, REVEAL_DISTANCE } from './landing-motion';

const GROUP: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.09, delayChildren: 0.02 } },
};

const ITEM: Variants = {
  hidden: { opacity: 0, y: REVEAL_DISTANCE.sm },
  visible: { opacity: 1, y: 0, transition: LANDING_SPRING },
};

/**
 * Section titles rise out of a mask, bottom edge first, like type coming up through a slot.
 * The clip extends past the box on every side so descenders and display-face overhangs are
 * never cut, and it is removed once the reveal ends.
 */
const HEADING: Variants = {
  hidden: { opacity: 0, y: '0.6em', clipPath: 'inset(100% -10% -25% -10%)' },
  visible: {
    opacity: 1,
    y: 0,
    clipPath: 'inset(-25% -10% -25% -10%)',
    transition: { duration: 0.95, ease: LANDING_EASE },
    transitionEnd: { clipPath: 'none' },
  },
};

/**
 * Orchestrated reveal for a section header (eyebrow → heading → lead → action).
 * Spread `group` on the wrapper, `heading` on the h2 and `item` on the other children;
 * swap each tag for its `motion.*` twin so markup, classes and layout stay identical.
 *
 * Reduced motion: `initial={false}` renders the final state immediately.
 */
export function useLandingReveal() {
  const reduceMotion = useReducedMotion();
  return {
    reduceMotion,
    group: {
      initial: reduceMotion ? (false as const) : ('hidden' as const),
      whileInView: 'visible' as const,
      viewport: LANDING_VIEWPORT,
      variants: GROUP,
    },
    item: { variants: ITEM },
    heading: { variants: HEADING },
  };
}
