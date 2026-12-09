/**
 * Stable public enrolment URLs. They open the existing checkout; they do not
 * create a second payment path.
 */

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;

export function isCourseSlug(slug: string): boolean {
  return SLUG.test(slug) && slug.length <= 120;
}

export function courseEnrolPath(slug: string): string {
  return `/courses/${encodeURIComponent(slug)}/enrol`;
}

export function membershipEnrolPath(): string {
  return '/membership/enrol';
}

export function absoluteUrl(origin: string, path: string): string {
  const base = origin.replace(/\/$/, '');
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}
