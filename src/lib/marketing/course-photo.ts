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

export const COURSE_PHOTO_FILES = [...new Set(RULES.map(([, file]) => `${DIR}${file}.webp`))];

export function courseFallbackPhoto(course: { title: string; category?: string | null }): string {
  // The title says more than the category, so it is tried on its own first.
  for (const text of [course.title, course.category ?? '']) {
    const hit = RULES.find(([pattern]) => pattern.test(text));
    if (hit) return `${DIR}${hit[1]}.webp`;
  }
  return `${DIR}team-leadership.webp`;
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
