/**
 * Photo for a course card that has no thumbnail of its own, picked from the site's own job photos
 * by what the course is about. First match wins, so the specific subjects come first.
 */
const DIR = '/images/courses/';

const RULES: readonly [RegExp, string][] = [
  [/asbestos/i, 'intro-asbestos-awareness'],
  [/social media|marketing/i, 'marketing-course'],
  [/sole trader|business admin/i, 'administration-course'],
  [/estimat|quot/i, 'pricing-quoting'],
  [/litigation|forensic|document|report/i, 'insurance-documentation'],
  [/project management/i, 'intro-project-management'],
  [/upholster/i, 'upholstery-cleaning'],
  [/rug\b/i, 'rug-cleaning'],
  [/carpet/i, 'carpet-cleaning-basics'],
  [/soot|smoke/i, 'intro-smoke-soot-restoration'],
  [/fire/i, 'fire-damage-assessment'],
  [/level 3.*mould|mould.*level 3/i, 'mould-remediation-level-3'],
  [/level 2.*mould|mould.*level 2/i, 'mould-remediation-level-2'],
  [/mould|microbial/i, 'intro-applied-microbial-remediation'],
  [/biolog|allerg|asthma/i, 'intro-biological-contaminants'],
  [/odour|deodor/i, 'thermal-fogging'],
  [/air quality|air scrubber|clean air/i, 'air-filtration-equipment'],
  [/hvac/i, 'intro-hvac-drying'],
  [/protective equipment|ppe/i, 'intro-ppe-equipment'],
  [/safety/i, 'whs-awareness'],
  [/moisture mapping/i, 'intro-digital-moisture-mapping'],
  [/thermograph/i, 'intro-infrared-thermography'],
  [/large loss|large-loss/i, 'intro-large-loss-drying'],
  [/psychrometr/i, 'intro-psychrometry-drying'],
  [/timber/i, 'timber-floor-restoration'],
  [/extraction/i, 'intro-water-extraction'],
  [/commercial buildings|complex/i, 'intro-applied-structural-drying'],
  [/envelope|difficult materials/i, 'wall-cavity-drying'],
  [/controlled environment/i, 'containment-barriers'],
  [/equipment|protocol/i, 'ventilation-equipment'],
  [/drying/i, 'intro-drying-techniques'],
  [/restoration|water/i, 'intro-water-damage-restoration'],
  [/clean/i, 'office-cleaning'],
  [/business/i, 'starting-a-business'],
];

/** Photos that can stand in for one another, so neighbouring cards do not show the same one. */
const POOLS: readonly (readonly string[])[] = [
  [
    'intro-drying-techniques',
    'intro-applied-structural-drying',
    'moisture-meter-training',
    'wall-cavity-drying',
    'intro-water-extraction',
    'subfloor-drying',
    'intro-water-damage-restoration',
    'concrete-moisture-testing',
    'ventilation-equipment',
    'emergency-response',
  ],
  [
    'intro-applied-microbial-remediation',
    'mould-remediation-level-2',
    'containment-barriers',
    'mould-remediation-level-3',
    'mould-remediation-level-1',
    'air-filtration-equipment',
  ],
  [
    'intro-smoke-soot-restoration',
    'fire-damage-assessment',
    'soot-removal',
    'contents-restoration',
  ],
  [
    'office-cleaning',
    'hard-floor-cleaning',
    'window-cleaning',
    'warehouse-cleaning',
    'retail-cleaning',
    'carpet-cleaning-basics',
  ],
  ['carpet-cleaning-basics', 'intro-carpet-cleaning-drying', 'rug-cleaning', 'upholstery-cleaning'],
  ['whs-awareness', 'intro-safety-procedures', 'intro-ppe-equipment', 'risk-assessment'],
  [
    'team-leadership',
    'starting-a-business',
    'administration-course',
    'communication-skills',
    'pricing-quoting',
    'customer-service',
    'marketing-course',
  ],
];

const toSrc = (file: string) => `${DIR}${file}.webp`;

export const COURSE_PHOTO_FILES = [
  ...new Set([...RULES.map(([, file]) => file), ...POOLS.flat()].map(toSrc)),
];

export function courseFallbackPhoto(course: { title: string; category?: string | null }): string {
  // The title says more than the category, so it is tried on its own first.
  for (const text of [course.title, course.category ?? '']) {
    const hit = RULES.find(([pattern]) => pattern.test(text));
    if (hit) return `${DIR}${hit[1]}.webp`;
  }
  return `${DIR}team-leadership.webp`;
}

/** Two rows of the three-column grid: a photo does not come back within this many cards. */
const REPEAT_GAP = 6;

/**
 * Stand-in photos for a list of cards, in order. A course keeps the photo of its own subject unless
 * a card close by already shows it, then it takes another photo from the same group.
 */
export function courseListPhotos(
  courses: readonly { title: string; category?: string | null; thumbnail_url?: string | null }[]
): string[] {
  const shown: string[] = [];
  return courses.map((course) => {
    const first = courseFallbackPhoto(course);
    const pool = POOLS.find((files) => files.some((file) => toSrc(file) === first)) ?? [];
    const options = [first, ...pool.map(toSrc)];
    const recent = shown.slice(-REPEAT_GAP);
    const pick =
      options.find((src) => !recent.includes(src)) ??
      // Every option is close by: take the one shown longest ago.
      options.reduce((a, b) => (shown.lastIndexOf(b) < shown.lastIndexOf(a) ? b : a));
    shown.push(course.thumbnail_url ? course.thumbnail_url : pick);
    return pick;
  });
}

/**
 * Cloudinary originals are multi-megabyte PNGs. Ask for a card-sized, modern format instead; any
 * other URL, or one that already carries a transformation, is returned as it is.
 */
export function cardSizedThumbnail(url: string): string {
  return url.replace(
    /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(?=v\d+\/)/,
    '$1f_auto,q_auto,c_limit,w_800/'
  );
}
