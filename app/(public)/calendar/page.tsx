import type { Metadata } from 'next';
import Link from 'next/link';

import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { CalendarAnytimeCourses } from '@/components/marketing/hub/CalendarAnytimeCourses';
import { CalendarEventLedger, CalendarMonthJump } from '@/components/marketing/hub/CalendarAgenda';
import { COMMUNITY_NAV } from '@/components/marketing/hub/community-nav';
import { HubEmptyState, HubFilterPills } from '@/components/marketing/hub/HubUi';
import { PageHero } from '@/components/marketing/page/PageHero';
import { PageSection } from '@/components/marketing/page/PageSection';
import { SectionNav } from '@/components/marketing/page/SectionNav';
import { PlatformMidCtaBanner } from '@/components/marketing/platform/PlatformPagePattern';
import { BreadcrumbSchema } from '@/components/seo';
import {
  buildCalendarCourseEntries,
  groupCoursesByTopic,
} from '@/lib/calendar/carsi-course-listing';
import { filterExcludedEvents } from '@/lib/calendar/event-exclusions';
import { getBackendOrigin } from '@/lib/env/public-url';
import { OG_IMAGES } from '@/lib/seo/og-image';
import { getPublishedCourseListItemsFromDatabase } from '@/lib/server/public-courses-list';
import { OG_LOCALE_FIELDS } from '@/lib/seo/locale';

export const metadata: Metadata = {
  title: 'Industry Calendar — Australian Restoration Courses & Events',
  description:
    'Australian-produced CARSI courses you can start any time, plus a national calendar of restoration, HVAC, flooring, and indoor environment industry events — conferences, training, webinars, and workshops.',
  keywords: [
    'restoration industry events',
    'HVAC conferences Australia',
    'flooring industry training',
    'indoor environment webinars',
    'IICRC events',
    'CARSI calendar',
    'industry networking Australia',
  ],
  openGraph: {
    ...OG_LOCALE_FIELDS,
    images: OG_IMAGES,
    title: 'Industry Calendar | CARSI Hub',
    description:
      'National calendar of Australian restoration and indoor environment industry events.',
    type: 'website',
    url: 'https://carsi.com.au/calendar',
  },
  alternates: { canonical: 'https://carsi.com.au/calendar' },
};

const BACKEND_URL = getBackendOrigin();

const EVENT_TYPES = [
  { value: 'conference', label: 'Conferences' },
  { value: 'training', label: 'Training' },
  { value: 'iicrc-school', label: 'IICRC Schools' },
  { value: 'carsi-training', label: 'CARSI Training Days' },
  { value: 'webinar', label: 'Webinars' },
  { value: 'workshop', label: 'Workshops' },
  { value: 'networking', label: 'Networking' },
];

const INDUSTRY_SEGMENTS = [
  'Restoration',
  'HVAC',
  'Flooring',
  'Indoor Air Quality',
  'Building & Construction',
  'Insurance & Claims',
  'Standards & Compliance',
];

interface EventSummary {
  id: string;
  title: string;
  event_type: string;
  industry_categories: string[];
  start_date: string;
  end_date: string | null;
  location_name: string | null;
  location_city: string | null;
  location_state: string | null;
  is_virtual: boolean;
  organiser_name: string | null;
  event_url: string | null;
  is_free: boolean;
  price_range: string | null;
  image_url: string | null;
  featured: boolean;
}

interface EventListResponse {
  data: EventSummary[];
  total: number;
  limit: number;
  offset: number;
}

async function getEvents(eventType?: string, category?: string): Promise<EventListResponse> {
  try {
    const params = new URLSearchParams({ limit: '50', offset: '0', upcoming_only: 'true' });
    if (eventType) params.set('event_type', eventType);
    if (category) params.set('category', category);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${BACKEND_URL}/api/events?${params}`, {
      next: { revalidate: 600 },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (!res.ok) return { data: [], total: 0, limit: 50, offset: 0 };
    const json = (await res.json()) as EventListResponse;
    const data = filterExcludedEvents(json.data ?? []);
    // Count the rows this page shows. The backend's total includes the events removed above.
    return { ...json, data, total: data.length };
  } catch {
    return { data: [], total: 0, limit: 50, offset: 0 };
  }
}

function groupByMonth(events: EventSummary[]): [string, EventSummary[]][] {
  const grouped = new Map<string, EventSummary[]>();
  for (const event of events) {
    const dt = new Date(event.start_date);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const existing = grouped.get(key) ?? [];
    existing.push(event);
    grouped.set(key, existing);
  }
  return Array.from(grouped.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => [key, list.sort((a, b) => a.start_date.localeCompare(b.start_date))]);
}

function calendarHref(type?: string, category?: string): string {
  const params = new URLSearchParams();
  if (type) params.set('type', type);
  if (category) params.set('category', category);
  const qs = params.toString();
  return qs ? `/calendar?${qs}` : '/calendar';
}

function nextEventCopy(event: EventSummary | undefined): string | null {
  if (!event) return null;
  const when = new Date(event.start_date).toLocaleDateString('en-AU', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return `Next dated listing: ${event.title} · ${when}`;
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; category?: string }>;
}) {
  const { type, category } = await searchParams;
  const { data: events, total } = await getEvents(type, category);

  let courseEntries: ReturnType<typeof buildCalendarCourseEntries> = [];
  try {
    courseEntries = buildCalendarCourseEntries(await getPublishedCourseListItemsFromDatabase());
  } catch {
    courseEntries = [];
  }
  const courseTopics = groupCoursesByTopic(courseEntries);
  const grouped = groupByMonth(events);
  const nextUp = events.slice().sort((a, b) => a.start_date.localeCompare(b.start_date))[0];
  const monthJumps = grouped.map(([key, list]) => ({
    key,
    label: new Date(list[0].start_date).toLocaleDateString('en-AU', {
      month: 'short',
      year: 'numeric',
    }),
    count: list.length,
  }));

  const breadcrumbs = [
    { name: 'Home', url: 'https://carsi.com.au' },
    { name: 'Industry Calendar', url: 'https://carsi.com.au/calendar' },
  ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />

      <PageHero
        scene="presenter"
        inset="tower-glass"
        title="Events and courses for the trade"
        lead={
          <>
            <p>
              National conferences, training, webinars and workshops for restoration and indoor
              environment crews, plus Australian-produced CARSI courses you can open tonight.
            </p>
            {nextEventCopy(nextUp) ? (
              <p className="font-semibold text-white">{nextEventCopy(nextUp)}</p>
            ) : null}
          </>
        }
        actions={
          <>
            <Link href="#carsi-courses" className={BUTTON_WHITE}>
              Courses you can start now
            </Link>
            <Link href="/submit/event" className={BUTTON_ON_DARK}>
              Submit an event
            </Link>
          </>
        }
      />
      <SectionNav items={COMMUNITY_NAV} current="/calendar" label="Community and resources" />

      <PageSection
        tone="soft"
        title="Upcoming events"
        lead={
          total > 0
            ? `${total} dated event${total === 1 ? '' : 's'} listed. Filter by type or trade, or jump to a month.`
            : 'Filter by event type or by trade.'
        }
      >
        <div className="space-y-4">
          <HubFilterPills
            label="Filter by event type"
            items={EVENT_TYPES}
            activeValue={type}
            allLabel="All types"
            buildHref={(value) => calendarHref(value, category)}
          />
          <HubFilterPills
            label="Filter by trade"
            items={INDUSTRY_SEGMENTS.map((seg) => ({ value: seg, label: seg }))}
            activeValue={category}
            allLabel="All trades"
            buildHref={(value) => calendarHref(type, value)}
          />
          <CalendarMonthJump months={monthJumps} />
        </div>

        <div className="mt-12">
          {grouped.length === 0 ? (
            <HubEmptyState
              title={
                type || category ? 'No events match those filters' : 'No dated events listed yet'
              }
              action={
                type || category
                  ? { href: '/calendar', label: 'See every event' }
                  : { href: '/submit/event', label: 'Submit an event' }
              }
            >
              {type || category
                ? 'Try a different event type or trade, or clear the filters.'
                : 'Running a conference, training day or webinar the trade should see? Listing it is free, and we review and publish within 24 hours.'}
            </HubEmptyState>
          ) : (
            <CalendarEventLedger grouped={grouped} />
          )}
        </div>
      </PageSection>

      <CalendarAnytimeCourses topics={courseTopics} courseCount={courseEntries.length} />

      <PlatformMidCtaBanner
        title="Have a day the trade should see?"
        lead="Submit it for free. We review and publish within 24 hours."
        primaryHref="/submit/event"
        primaryLabel="Submit event"
      />

      <HomeFinalCtaSection scene="drying-office" />
    </>
  );
}
