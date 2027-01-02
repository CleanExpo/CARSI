import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EXCLUDED_NAMES } from './event-exclusions';

// The real pages, run with a fake events backend. Founder rule: CARSI names no other training
// business. The names come from the one owned list, so none is written here.
vi.mock('@/lib/server/public-courses-list', () => ({
  getPublishedCourseListItemsFromDatabase: async () => [],
}));
class NotFound extends Error {}
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  notFound: () => {
    throw new NotFound();
  },
}));

const { default: EventDetailPage, generateMetadata } =
  await import('../../../app/(public)/calendar/[id]/page');
const { default: CalendarPage } = await import('../../../app/(public)/calendar/page');

const event = (over: Record<string, unknown> = {}) => ({
  id: '1',
  title: 'Water restoration workshop',
  description: 'A day on drying.',
  event_type: 'workshop',
  industry_categories: ['Restoration'],
  start_date: '2027-02-01T00:00:00Z',
  end_date: null,
  location_name: 'Town Hall',
  location_address: null,
  location_city: 'Brisbane',
  location_state: 'QLD',
  location_lat: null,
  location_lng: null,
  is_virtual: false,
  organiser_name: 'Drying Club',
  organiser_url: null,
  event_url: null,
  schema_event_status: 'EventScheduled',
  ticket_url: null,
  is_free: true,
  price_range: null,
  image_url: null,
  featured: false,
  ...over,
});

const backend = (body: unknown) =>
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status: 200 }));
const params = Promise.resolve({ id: '1' });
const name = EXCLUDED_NAMES[1];

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe('event page', () => {
  it('positive control: an ordinary event is shown', async () => {
    backend(event());
    expect((await generateMetadata({ params })).title).toContain('Water restoration workshop');
    const html = renderToStaticMarkup(await EventDetailPage({ params }));
    expect(html).toContain('Drying Club');
  });

  for (const over of [
    { title: name },
    { organiser_name: name },
    { description: `By ${name}` },
    { organiser_url: `https://example.org/${name.replace(/ /g, '-')}` },
  ]) {
    it(`an excluded event is not found, in the page or its title: ${Object.keys(over)[0]}`, async () => {
      backend(event(over));
      const metadata = await generateMetadata({ params });
      expect(metadata.title).toBe('Event Not Found | CARSI Hub');
      expect(JSON.stringify(metadata)).not.toContain(name);
      await expect(EventDetailPage({ params })).rejects.toBeInstanceOf(NotFound);
    });
  }
});

describe('calendar list', () => {
  const render = async () =>
    renderToStaticMarkup(await CalendarPage({ searchParams: Promise.resolve({}) }));
  const upcoming = (html: string) =>
    html
      .replace(/<[^>]*>/g, '|')
      .split(/\|+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .join('|');

  it('counts only the events it shows', async () => {
    backend({
      data: [event(), event({ id: '2', organiser_name: name })],
      total: 2,
      limit: 50,
      offset: 0,
    });
    const html = await render();
    expect(html).not.toContain(name);
    expect(upcoming(html)).toContain('|1 dated event listed.');
  });

  it('shows no count when every event is removed', async () => {
    backend({ data: [event({ title: name })], total: 1, limit: 50, offset: 0 });
    const text = upcoming(await render());
    expect(text).toContain('|Upcoming events|');
    expect(text).not.toMatch(/\d+ dated event/);
  });
});
