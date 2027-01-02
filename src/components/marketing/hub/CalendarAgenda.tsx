import Link from 'next/link';

import { PANEL_LINK, PANEL_TITLE, PANEL_WHITE } from '@/components/marketing/page/PageSection';

export type CalendarEventRow = {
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
  is_free: boolean;
  featured: boolean;
};

const TYPE_LABEL: Record<string, string> = {
  conference: 'Conference',
  training: 'Training',
  'iicrc-school': 'IICRC school',
  'carsi-training': 'CARSI training day',
  webinar: 'Webinar',
  workshop: 'Workshop',
  networking: 'Networking',
};

function isSameCalendarDay(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function dateStamp(iso: string) {
  const d = new Date(iso);
  return {
    day: d.toLocaleDateString('en-AU', { day: '2-digit' }),
    weekday: d.toLocaleDateString('en-AU', { weekday: 'short' }),
    month: d.toLocaleDateString('en-AU', { month: 'short' }),
  };
}

function formatRange(start: string, end: string | null): string {
  const startDt = new Date(start);
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };
  if (!end) return startDt.toLocaleDateString('en-AU', opts);
  const endDt = new Date(end);
  if (startDt.toDateString() === endDt.toDateString()) {
    return startDt.toLocaleDateString('en-AU', opts);
  }
  return `${startDt.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} – ${endDt.toLocaleDateString('en-AU', opts)}`;
}

function locationOf(event: CalendarEventRow): string {
  if (event.is_virtual) return 'Online';
  return (
    [event.location_name, event.location_city, event.location_state].filter(Boolean).join(', ') ||
    'Australia'
  );
}

export function CalendarMonthJump({
  months,
}: {
  months: { key: string; label: string; count: number }[];
}) {
  if (months.length === 0) return null;
  return (
    <nav aria-label="Jump to month" className="flex flex-wrap gap-x-6">
      {months.map((month) => (
        <a
          key={month.key}
          href={`#month-${month.key}`}
          className="inline-flex min-h-11 items-center gap-2 font-semibold text-[#146fc2] underline-offset-4 hover:underline"
        >
          {month.label}
          <span className="font-normal text-slate-600">{month.count}</span>
        </a>
      ))}
    </nav>
  );
}

export function CalendarEventLedger({ grouped }: { grouped: [string, CalendarEventRow[]][] }) {
  return (
    <div className="space-y-16">
      {grouped.map(([monthKey, monthEvents]) => (
        <section key={monthKey} id={`month-${monthKey}`} className="scroll-mt-28">
          <h3 className={`md:text-3xl ${PANEL_TITLE}`}>
            {new Date(monthEvents[0].start_date).toLocaleDateString('en-AU', {
              month: 'long',
              year: 'numeric',
            })}
          </h3>
          <ol className="mt-6 space-y-4">
            {monthEvents.map((event) => {
              const stamp = dateStamp(event.start_date);
              const facts = [
                TYPE_LABEL[event.event_type] ?? event.event_type.replace(/-/g, ' '),
                isSameCalendarDay(event.start_date) ? 'Today' : null,
                event.is_free ? 'Free' : null,
                event.featured ? 'Featured' : null,
              ].filter(Boolean);
              return (
                <li key={event.id}>
                  <Link
                    href={`/calendar/${event.id}`}
                    className={`${PANEL_WHITE} ${PANEL_LINK} gap-5 sm:flex-row sm:items-center sm:gap-10`}
                  >
                    <span className="flex shrink-0 items-baseline gap-3 sm:w-28 sm:flex-col sm:gap-1">
                      <span className="font-[family-name:var(--font-display)] text-5xl leading-none font-semibold tracking-[-0.03em] text-[#146fc2] tabular-nums">
                        {stamp.day}
                      </span>
                      <span className="text-sm font-semibold text-slate-600">
                        {stamp.weekday}, {stamp.month}
                      </span>
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-slate-600">
                        {facts.join(', ')}
                      </span>
                      <span className={`mt-1 block group-hover:text-[#146fc2] ${PANEL_TITLE}`}>
                        {event.title}
                      </span>
                      <span className="mt-2 block text-[15px] text-slate-600">
                        {formatRange(event.start_date, event.end_date)}, {locationOf(event)}
                        {event.organiser_name ? `. By ${event.organiser_name}` : ''}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
