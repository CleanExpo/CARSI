/**
 * The public catalogue an agent is allowed to see: published courses, the
 * price, and CEC hours only where an approval is in force. No learner records.
 */
import type { CourseListItem } from '@/lib/course-list-item';
import { INDIVIDUAL_MEMBERSHIP, membershipAmountAud } from '@/lib/lms/membership-prices';
import { INDIVIDUAL_TIERS } from '@/lib/lms/pricing-tiers';
import { selectCurrentCecCourses } from '@/lib/seed/cec-approvals';
import { agentCacheSeconds, type AgentCatalogue, type AgentCourse } from '@/lib/seo/agent-markdown';
import { hasPublicCoursePage } from '@/lib/seo/public-course-page';
import { getPublishedCourseListItemsFromDatabase } from '@/lib/server/public-courses-list';
import { subscriptionsEnabled } from '@/lib/server/subscriptions-flag';

const SUMMARY_LIMIT = 600;

export function plainText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SUMMARY_LIMIT);
}

function priceAud(course: CourseListItem): number | null {
  if (course.is_free || Number(course.price_aud) === 0) return 0;
  const price = Number(course.price_aud);
  return Number.isFinite(price) && price >= 0 ? price : null;
}

export function membershipFacts(subscriptionsOn: boolean): AgentCatalogue['membership'] {
  const tier = INDIVIDUAL_TIERS.find((t) => t.id === 'pro_annual');
  return {
    priceAud: membershipAmountAud(INDIVIDUAL_MEMBERSHIP),
    available: subscriptionsOn,
    terms: tier?.description ?? '',
  };
}

/** Build the agent catalogue from a published-course read. `null` means the read failed. */
export function catalogueFromItems(
  items: readonly CourseListItem[] | null,
  subscriptionsOn: boolean,
  now: Date = new Date()
): AgentCatalogue {
  const membership = membershipFacts(subscriptionsOn);
  if (!items || items.length === 0) {
    return { available: false, courses: [], membership };
  }
  const published = items.filter(hasPublicCoursePage);
  const cec = new Map(
    selectCurrentCecCourses(published, now).map((row) => [
      row.course.slug,
      { hours: row.approvedHours, expiresOn: row.expiresAt.slice(0, 10) },
    ])
  );
  const courses: AgentCourse[] = published.map((course) => {
    const approval = cec.get(course.slug) ?? null;
    const price = priceAud(course);
    return {
      slug: course.slug,
      title: course.title,
      summary: plainText(course.short_description) || course.title,
      priceAud: price,
      isFree: Boolean(course.is_free) || price === 0,
      resolvedCecHours: approval?.hours ?? null,
      cecExpiresOn: approval?.expiresOn ?? null,
    };
  });
  return { available: true, courses, membership };
}

type Cache = { at: number; value: AgentCatalogue };

let cache: Cache | null = null;
const CACHE_MS = 60_000;

export type CatalogueDeps = {
  readItems?: () => Promise<CourseListItem[]>;
  subscriptionsOn?: () => boolean;
  now?: Date;
  /** Skip the process cache. Tests pass this. */
  fresh?: boolean;
};

export async function loadAgentCatalogue(deps: CatalogueDeps = {}): Promise<AgentCatalogue> {
  const now = deps.now ?? new Date();
  const subscriptionsOn = (deps.subscriptionsOn ?? subscriptionsEnabled)();
  if (
    !deps.fresh &&
    !deps.readItems &&
    cache &&
    now.getTime() - cache.at < CACHE_MS &&
    agentCacheSeconds(now, cache.value) >= 1
  ) {
    return cache.value;
  }
  let items: CourseListItem[] | null;
  try {
    const read = deps.readItems ?? getPublishedCourseListItemsFromDatabase;
    items = await read();
  } catch (error) {
    console.error('[agent-catalogue] published course read failed', error);
    items = null;
  }
  const value = catalogueFromItems(items, subscriptionsOn, now);
  if (!deps.fresh && !deps.readItems && value.available) {
    cache = { at: Date.now(), value };
  }
  return value;
}

/** Test hook. */
export function clearAgentCatalogueCache(): void {
  cache = null;
}
