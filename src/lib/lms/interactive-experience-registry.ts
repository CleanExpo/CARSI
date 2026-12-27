import {
  FIRE_SMOKE_INTERACTIVE_PILOT,
  WATER_DAMAGE_INTERACTIVE_PILOT,
} from '@/lib/lms/interactive-experience-data';
import type { InteractiveExperience } from '@/lib/lms/interactive-experience-types';
import { PPE_EXPERIENCES } from '@/lib/lms/watch-listen/ppe-experiences';
import { WATER_EXPERIENCES } from '@/lib/lms/watch-listen/water-experiences';

const OPTIONAL_EXPERIENCES = [...PPE_EXPERIENCES, ...WATER_EXPERIENCES];

const REGISTRY: Record<string, InteractiveExperience> = {
  [WATER_DAMAGE_INTERACTIVE_PILOT.id]: WATER_DAMAGE_INTERACTIVE_PILOT,
  [FIRE_SMOKE_INTERACTIVE_PILOT.id]: FIRE_SMOKE_INTERACTIVE_PILOT,
  ...Object.fromEntries(OPTIONAL_EXPERIENCES.map((e) => [e.id, e])),
};

export function getInteractiveExperienceById(id: string): InteractiveExperience | null {
  const key = id.trim();
  return Object.hasOwn(REGISTRY, key) ? REGISTRY[key]! : null;
}

/** The watch-and-listen scenarios are optional; every other experience is required. */
export function isOptionalExperience(id: string): boolean {
  return OPTIONAL_EXPERIENCES.some((e) => e.id === id);
}

export function listInteractiveExperienceIds(): string[] {
  return Object.keys(REGISTRY);
}
