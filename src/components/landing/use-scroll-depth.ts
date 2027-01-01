'use client';

import { useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import type { RefObject } from 'react';

// No spring smoothing: a spring keeps computing frames after scrolling stops, and measured
// ~3x the long animation frames on desktop. Values track scroll directly and go idle with it.

/**
 * Parallax depth for a large visual: while it crosses the viewport it drifts from
 * `+distance` to `-distance` px, so it moves slightly slower than the page. Transform only
 * (no layout). Returns 0 under reduced motion.
 */
export function useScrollDepth(
  ref: RefObject<HTMLElement | null>,
  distance = 36
): MotionValue<number> | number {
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], [distance, -distance]);
  return reduceMotion ? 0 : y;
}

/**
 * 0 → 1 progress as an element travels from `start` to `end` of the viewport, smoothed.
 * Used to draw a path in step with the reader's scroll. Returns 1 under reduced motion.
 */
export function useScrollDraw(
  ref: RefObject<Element | null>,
  offset: ['start 0.85', 'end 0.65'] | [string, string] = ['start 0.85', 'end 0.65']
): MotionValue<number> | number {
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref as RefObject<HTMLElement | null>,
    offset: offset as never,
  });
  return reduceMotion ? 1 : scrollYProgress;
}
