/**
 * The psychrometric practice resource: a chart and calculator the learner works inside the lesson.
 * It is practice, not assessment. Nothing is marked and nothing is stored.
 *
 * Modes, one per job the lesson teaches:
 *   read     one reading; shows g/kg
 *   surface  one reading and a surface temperature; shows whether the surface will be wet
 *   vpd      one reading; shows the vapour pressure deficit
 *   removal  air into and out of a dehumidifier; shows litres a day
 *   compare  two readings; shows the difference in g/kg (indoors and outdoors, two meters, two days)
 */

export const PRACTICE_MODES = ['read', 'surface', 'vpd', 'removal', 'compare'] as const;
export type PracticeMode = (typeof PRACTICE_MODES)[number];

export interface PracticeValues {
  /** First reading: °C and %RH. */
  t: number;
  rh: number;
  /** Second reading, for `removal` and `compare`. */
  t2?: number;
  rh2?: number;
  /** Surface temperature in °C, for `surface`. */
  surface?: number;
  /** Airflow in m³/h, for `removal`. */
  airflow?: number;
}

export interface PracticePreset {
  label: string;
  values: PracticeValues;
}

export interface PsychrometricPracticeResource {
  kind: 'psychrometric-practice';
  label: string;
  /** Never set. Declared so the union stays compatible with `{ url?: string }` consumers. */
  url?: undefined;
  mode: PracticeMode;
  /** What to do, in a sentence or two. */
  task: string;
  /** Names for the two readings, e.g. ["Inside", "Outside"]. */
  names: [string, string];
  presets: PracticePreset[];
}

/**
 * Slider minimum, maximum and step. A stored value the slider could not show is refused, so the
 * number on the page and the position of the slider never disagree.
 */
export const PRACTICE_LIMITS = {
  t: [5, 45, 1],
  rh: [10, 100, 1],
  t2: [5, 45, 1],
  rh2: [10, 100, 1],
  surface: [5, 40, 1],
  airflow: [100, 1000, 50],
} as const satisfies Record<keyof PracticeValues, readonly [number, number, number]>;

const NEEDS: Record<PracticeMode, (keyof PracticeValues)[]> = {
  read: ['t', 'rh'],
  surface: ['t', 'rh', 'surface'],
  vpd: ['t', 'rh'],
  removal: ['t', 'rh', 't2', 'rh2', 'airflow'],
  compare: ['t', 'rh', 't2', 'rh2'],
};

/** The values a mode uses, in the order its sliders are shown. */
export function valuesForMode(mode: PracticeMode): readonly (keyof PracticeValues)[] {
  return NEEDS[mode];
}

function parseValues(raw: unknown, mode: PracticeMode): PracticeValues | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const out: Partial<PracticeValues> = {};
  for (const key of NEEDS[mode]) {
    const value = source[key];
    const [min, max, step] = PRACTICE_LIMITS[key];
    if (
      typeof value !== 'number' ||
      !(value >= min && value <= max) ||
      (value - min) % step !== 0
    ) {
      return null;
    }
    out[key] = value;
  }
  return out as PracticeValues;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Null when the stored shape is wrong: the lesson then shows without the practice. */
export function parsePsychrometricPractice(raw: unknown): PsychrometricPracticeResource | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const mode = PRACTICE_MODES.find((m) => m === o.mode);
  if (!mode || !Array.isArray(o.presets)) return null;
  const presets: PracticePreset[] = [];
  for (const item of o.presets) {
    const label = text((item as { label?: unknown } | null)?.label);
    const values = parseValues((item as { values?: unknown } | null)?.values, mode);
    if (label && values) presets.push({ label, values });
  }
  if (presets.length === 0) return null;
  const names = Array.isArray(o.names) ? o.names.map(text) : [];
  return {
    kind: 'psychrometric-practice',
    label: text(o.label) || 'Try it on the chart',
    mode,
    task: text(o.task),
    names: [names[0] || 'In', names[1] || 'Out'],
    presets,
  };
}
