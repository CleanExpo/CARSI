import { MapPin } from 'lucide-react';
import Link from 'next/link';

import { HomeFaqSection } from '@/components/landing/HomeFaqSection';
import { HomeFinalCtaSection } from '@/components/landing/HomeFinalCtaSection';
import { BUTTON_BLUE, BUTTON_ON_DARK, BUTTON_WHITE } from '@/components/marketing/buttons';
import { CcwEventNav } from '@/components/marketing/CcwEventNav';
import { BusinessOffersCompare } from '@/components/marketing/BusinessOffersCompare';
import { CcwFreeTools } from '@/components/marketing/CcwFreeTools';
import { CcwRoadshowBooking } from '@/components/marketing/CcwRoadshowBooking';
import { PageHero } from '@/components/marketing/page/PageHero';
import { PhotoSection, ScenePhoto } from '@/components/marketing/page/PagePhoto';
import type { PageSceneKey } from '@/lib/marketing/page-scenes';
import {
  PageSection,
  PANEL_BODY,
  PANEL_SOFT,
  PANEL_TITLE,
  PANEL_WHITE,
  SectionHead,
} from '@/components/marketing/page/PageSection';
import { BreadcrumbSchema, FAQSchema, ItemListSchema } from '@/components/seo';
import { getPublicSiteUrl } from '@/lib/env/public-url';
import { serializeJsonLd } from '@/lib/seo/json-ld';
import {
  allowsFreeEntryRegistration,
  buildCcwRoadshowEventJsonLd,
  ccwRoadshowCampaignPillars,
  ccwRoadshowEvents,
  ccwRoadshowFacilityAdvantages,
  ccwRoadshowFreeEntryOffer,
  ccwRoadshowHeroHeadline,
  ccwRoadshowPath,
  ccwRoadshowPresenter,
  ccwRoadshowTicketPackages,
  ccwRoadshowTitle,
  ccwRoadshowTopics,
  formatAudFromCents,
  formatCcwVenue,
  getCcwCityVenue,
  getCcwRegisterInterestHref,
  getCcwRoadshowCostAnswer,
  getUpcomingFreeEntryCities,
  getCcwRoadshowEvent,
  getCcwRoadshowEventPath,
  getNextCcwCitySitting,
  hasCcwRoadshowSessionEnded,
  isOpenFreeEntrySitting,
  type CcwRoadshowEvent,
} from '@/lib/marketing/ccw-roadshow';
import { getBusinessOffers } from '@/lib/marketing/business-offers';

const siteUrl = getPublicSiteUrl();
const canonical = `${siteUrl}${ccwRoadshowPath}`;

type CityPhotos = {
  scene: PageSceneKey;
  inset: PageSceneKey;
  pillars: readonly PageSceneKey[];
  venue: PageSceneKey;
  closing: PageSceneKey;
};

const CITY_PHOTOS: Record<string, CityPhotos> = {
  all: {
    scene: 'presenter',
    inset: 'van',
    pillars: ['rug-wash', 'hard-floor', 'quoting'],
    venue: 'upholstery',
    closing: 'drying-office',
  },
  Melbourne: {
    scene: 'carpet-office',
    inset: 'presenter',
    pillars: ['timber-floor', 'vehicle', 'laptop-desk'],
    venue: 'rug-wash',
    closing: 'stone-floor',
  },
  Sydney: {
    scene: 'stone-floor',
    inset: 'rug-wash',
    pillars: ['upholstery', 'owner', 'moisture-map'],
    venue: 'hard-floor',
    closing: 'city-windows',
  },
};

const breadcrumbs = [
  { name: 'Home', url: siteUrl },
  { name: 'Events', url: `${siteUrl}${ccwRoadshowPath}` },
  { name: ccwRoadshowTitle, url: canonical },
];

/** The venue answer follows each city's next sitting, so the FAQ is built per render. */
function buildFaqs(now: Date) {
  return [
    {
      question: 'Who should attend the CARSI Business Growth Days?',
      answer:
        'The days suit carpet cleaning operators, rug and stain removal technicians, tile cleaning teams, cleaners adding carpet cleaning, and owners looking for practical business growth support.',
    },
    {
      question: 'How much does it cost?',
      answer: getCcwRoadshowCostAnswer(now),
    },
    {
      question: 'Where are the Melbourne, Sydney and Brisbane events held?',
      answer: (['Melbourne', 'Sydney', 'Brisbane'] as const)
        .map((city) => `${city} is held at ${formatCcwVenue(getCcwCityVenue(city, now))}.`)
        .join(' '),
    },
    {
      question: 'What topics are covered?',
      answer:
        'The program connects carpet cleaning, rug cleaning, stain removal, tile cleaning, professional equipment, chemistry, service design, quoting confidence, profitable service growth and practical CCW facility demonstrations.',
    },
  ];
}

export type CcwFocusCity = string;

function nextDatesAnnouncement(
  city?: CcwRoadshowEvent['city'],
  next?: CcwRoadshowEvent | null
): string {
  return `${city ? `Next ${city} dates` : 'Next roadshow dates'}: ${next ? next.dates : 'to be announced'}`;
}

/**
 * Shown instead of any booking once the sitting a page is about has ended: points at the city's
 * next sitting when one is ahead, otherwise invites interest in dates not yet set.
 */
function CcwRegisterInterest({ city, now }: { city?: CcwRoadshowEvent['city']; now: Date }) {
  const next = city ? getNextCcwCitySitting(city, now) : null;
  return (
    <>
      <h3 className={PANEL_TITLE}>{nextDatesAnnouncement(city, next)}</h3>
      <p className={`mt-4 ${PANEL_BODY}`}>
        {city
          ? `${city} training is held at ${formatCcwVenue(getCcwCityVenue(city, now))}.`
          : 'Training is held at Carpet Cleaners Warehouse stores in Melbourne, Sydney and Brisbane.'}{' '}
        {next
          ? 'See the next sitting for times and booking.'
          : 'Leave your details and CARSI will contact you when the next dates are confirmed.'}
      </p>
      <Link
        href={next ? getCcwRoadshowEventPath(next) : getCcwRegisterInterestHref(city)}
        className={`mt-7 ${BUTTON_BLUE}`}
      >
        {next ? `View the next ${city} sitting` : 'Register your interest'}
      </Link>
    </>
  );
}

export function CcwRoadshowContent({ focusSlug }: { focusSlug?: CcwFocusCity }) {
  const focusEvent = focusSlug ? getCcwRoadshowEvent(focusSlug) : null;
  const currentHref = focusEvent ? getCcwRoadshowEventPath(focusEvent) : ccwRoadshowPath;
  const schemaEvents = focusEvent ? [focusEvent] : ccwRoadshowEvents;
  // Event markup only while a session has not ended; finished sessions carry none.
  const now = new Date();
  const faqs = buildFaqs(now);
  const eventSchemas = schemaEvents.flatMap((event) => {
    const schema = buildCcwRoadshowEventJsonLd(event, {
      now,
      url: `${siteUrl}${getCcwRoadshowEventPath(event)}`,
      image: `${siteUrl}/og-image.png`,
    });
    return schema ? [schema] : [];
  });
  // A sitting that has ended is never presented as upcoming: no dates, no booking, no offer.
  const upcomingEvents = ccwRoadshowEvents.filter(
    (event) => !hasCcwRoadshowSessionEnded(event, now)
  );
  const nextDatesTba = focusEvent
    ? hasCcwRoadshowSessionEnded(focusEvent, now)
    : upcomingEvents.length === 0;
  // The free-entry offer shows only while a free-token sitting is still ahead.
  const freeEntryCities = getUpcomingFreeEntryCities(now);
  const showFreeOffer = focusEvent
    ? isOpenFreeEntrySitting(focusEvent, now)
    : freeEntryCities.length > 0;
  // When the focused sitting has ended but its city has a later one, point at that sitting.
  const nextCitySitting =
    focusEvent && nextDatesTba ? getNextCcwCitySitting(focusEvent.city, now) : null;
  const pageFaqs =
    focusEvent?.bookingUrl && !nextDatesTba
      ? [
          faqs[0],
          {
            question: 'How much does it cost?',
            answer: `Seats are booked through Carpet Cleaners Warehouse.${focusEvent.unitAmountCents !== undefined ? ` ${formatAudFromCents(focusEvent.unitAmountCents)} including GST per person.` : ''}${focusEvent.giftCardAmountCents !== undefined ? ` One ${formatAudFromCents(focusEvent.giftCardAmountCents)} CCW gift card per registration, redeemable after the course.` : ''}${focusEvent.maxRegistrationsPerCustomer !== undefined ? ` Maximum ${focusEvent.maxRegistrationsPerCustomer} registrations per customer.` : ''}`,
          },
          {
            question: 'Where and when is the Brisbane training?',
            answer: `${focusEvent.dateRangeLabel}. ${focusEvent.timeLabel}, at ${focusEvent.venueName}, ${focusEvent.streetAddress}, ${focusEvent.suburbStatePostcode}.`,
          },
          faqs[3],
        ]
      : faqs;

  const photos = CITY_PHOTOS[focusEvent?.city ?? ''] ?? CITY_PHOTOS.all;

  // No strip of "to be announced" values: an ended sitting shows only its city's next dates, if any.
  const heroStats = nextDatesTba
    ? focusEvent && nextCitySitting
      ? [{ value: nextCitySitting.dates, label: `Next in ${focusEvent.city}` }]
      : undefined
    : [
        {
          value: focusEvent?.dates ?? '3 cities',
          label: focusEvent?.city ?? 'Melbourne, Sydney and Brisbane',
        },
        {
          value: focusEvent
            ? allowsFreeEntryRegistration(focusEvent)
              ? 'Free'
              : 'Via CCW'
            : 'Varies',
          label: 'Entry',
        },
        { value: '2 days', label: focusEvent?.timeLabel ?? 'Times vary by event' },
        { value: String(focusEvent?.capacity ?? 20), label: 'Room size' },
      ];

  return (
    <>
      <BreadcrumbSchema items={breadcrumbs} />
      <FAQSchema questions={pageFaqs} />
      <ItemListSchema
        name="CARSI Business Growth Days event dates"
        description="Melbourne, Sydney and Brisbane CARSI roadshow events for cleaners who want better jobs, stronger quoting confidence and practical business growth."
        items={ccwRoadshowEvents.map((event) => ({
          name: event.title,
          description: event.description,
          url: `${canonical}?event=${event.slug}`,
        }))}
      />
      {eventSchemas.map((schema) => (
        <script
          key={String(schema.url)}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
        />
      ))}

      <PageHero
        scene={photos.scene}
        inset={photos.inset}
        title={
          focusEvent?.bookingUrl && !nextDatesTba
            ? focusEvent.title
            : focusEvent
              ? `${focusEvent.city} growth days`
              : ccwRoadshowHeroHeadline
        }
        lead={
          <>
            <p className="font-semibold text-white">
              Two days with {ccwRoadshowPresenter.name}
              {nextDatesTba
                ? ` · ${nextDatesAnnouncement(focusEvent?.city, nextCitySitting)}`
                : focusEvent
                  ? ` · ${focusEvent.dates}`
                  : ''}
            </p>
            <p>
              {focusEvent?.bookingUrl && !nextDatesTba
                ? focusEvent.description
                : 'Practical business-growth training inside Carpet Cleaners Warehouse locations. Connect training, equipment, chemistry, quoting and services that can grow profitably.'}
            </p>
            {focusEvent && nextDatesTba ? (
              <p>Where we train: {formatCcwVenue(getCcwCityVenue(focusEvent.city, now))}</p>
            ) : null}
          </>
        }
        actions={
          <>
            <Link href="#booking" className={BUTTON_WHITE}>
              {nextDatesTba ? 'Get the next dates' : 'Book a place'}
            </Link>
            <Link href="#program" className={BUTTON_ON_DARK}>
              View the program
            </Link>
          </>
        }
        stats={heroStats}
      />
      <CcwEventNav current={currentHref} />

      <PageSection id="booking">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
          <div>
            <SectionHead title="Walk away with a plan you can use" size="md" />
            <ul className="mt-8 border-t border-slate-200">
              {ccwRoadshowCampaignPillars.achieve.points.map((item) => (
                <li
                  key={item}
                  className="border-b border-slate-200 py-5 text-base leading-relaxed text-slate-700 md:text-lg"
                >
                  {item}
                </li>
              ))}
            </ul>
            <p className="mt-8 text-base leading-relaxed text-slate-600">
              Covered over the two days:{' '}
              {ccwRoadshowTopics
                .map((topic) => topic.toLowerCase().replace('ccw', 'CCW'))
                .join(', ')}
              .
            </p>
          </div>
          <div>
            {nextDatesTba ? (
              <div className={`${PANEL_SOFT} md:p-12`}>
                <CcwRegisterInterest city={focusEvent?.city} now={now} />
              </div>
            ) : (
              <CcwRoadshowBooking events={upcomingEvents} initialSlug={focusSlug} />
            )}
          </div>
        </div>
      </PageSection>

      <PageSection
        id="program"
        tone="soft"
        title="Business improvement, not just a chemical day"
        lead="Two days with Phill, CARSI and the CCW team connecting services, equipment, chemicals and real customer decisions into a plan you can use."
        size="md"
      >
        <div className="grid gap-5 md:grid-cols-3">
          {Object.values(ccwRoadshowCampaignPillars).map((pillar, index) => (
            <article key={pillar.eyebrow} className="overflow-hidden rounded-[1.75rem] bg-white">
              <ScenePhoto
                scene={photos.pillars[index % photos.pillars.length]}
                className="aspect-[4/3] rounded-none"
                sizes="(min-width: 768px) 30vw, 94vw"
              />
              <div className="p-7 md:p-8">
                <h3 className={PANEL_TITLE}>{pillar.title}</h3>
                <p className={`mt-4 ${PANEL_BODY}`}>{pillar.body}</p>
              </div>
            </article>
          ))}
        </div>
      </PageSection>

      {nextDatesTba ? null : (
        <PageSection tone="blue">
          {!showFreeOffer ? (
            <SectionHead
              size="md"
              title={`${focusEvent ? `${focusEvent.city} seats` : 'Seats'} are sold by Carpet Cleaners Warehouse`}
              lead={
                focusEvent
                  ? `${freeEntryCities.length > 0 ? `${focusEvent.city} is not part of the free CCW entry offer. ` : ''}Contact Carpet Cleaners Warehouse to book a place for ${focusEvent.dates}.`
                  : 'Contact Carpet Cleaners Warehouse to book a place at an upcoming sitting.'
              }
            />
          ) : (
            <>
              <SectionHead
                size="md"
                title={ccwRoadshowFreeEntryOffer.headline}
                lead={
                  <>
                    <p className="font-semibold text-slate-950">Free CCW customer entry</p>
                    <p>
                      {ccwRoadshowFreeEntryOffer.detail}
                      {focusEvent
                        ? ''
                        : ` This applies to ${freeEntryCities.join(' and ')} only. Other sittings are booked through Carpet Cleaners Warehouse.`}
                    </p>
                  </>
                }
              />
              <div className="mt-12 grid gap-5 md:grid-cols-2">
                {ccwRoadshowTicketPackages.map((pkg) => (
                  <div key={pkg.id} className={PANEL_WHITE}>
                    <h3 className={PANEL_TITLE}>{pkg.label}</h3>
                    <p className="mt-3 font-[family-name:var(--font-display)] text-5xl font-semibold tracking-[-0.03em] text-slate-950">
                      {formatAudFromCents(pkg.unitAmountCents)}
                    </p>
                    <p className={`mt-3 ${PANEL_BODY}`}>{pkg.description}</p>
                  </div>
                ))}
              </div>
              <Link href="#booking" className={`mt-8 ${BUTTON_BLUE}`}>
                Claim your free entry token
              </Link>
            </>
          )}
        </PageSection>
      )}

      <PageSection
        title="Dates and venues"
        lead="Check the times for each sitting. Rooms stay small so the work stays practical."
      >
        <ol className="border-t border-slate-300">
          {ccwRoadshowEvents.map((event) => {
            const free = allowsFreeEntryRegistration(event);
            const ended = hasCcwRoadshowSessionEnded(event, now);
            return (
              <li key={event.slug} className="border-b border-slate-300">
                <Link
                  href={getCcwRoadshowEventPath(event)}
                  aria-current={focusSlug === event.slug ? 'true' : undefined}
                  className="group grid gap-3 py-7 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] md:items-center md:gap-10"
                >
                  <div>
                    <h3 className="font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.015em] text-slate-950 group-hover:text-[#146fc2] md:text-3xl">
                      {event.city}
                    </h3>
                    <p className="mt-1 text-base font-semibold text-slate-700">{event.dates}</p>
                  </div>
                  <div className="text-[15px] leading-relaxed text-slate-600">
                    <p className="flex items-start gap-2">
                      <MapPin className="mt-1 h-4 w-4 shrink-0 text-[#146fc2]" aria-hidden />
                      <span>
                        {event.venueName}, {event.streetAddress}, {event.suburbStatePostcode}
                      </span>
                    </p>
                    <p className="mt-1 pl-6">{event.timeLabel}</p>
                  </div>
                  <span
                    className={`justify-self-start rounded-full px-3.5 py-1.5 text-sm font-semibold ${
                      ended ? 'bg-slate-100 text-slate-600' : 'bg-[#e6f0fb] text-[#0f5fa8]'
                    }`}
                  >
                    {ended ? 'Past session' : free ? 'Free CCW entry' : 'Booked through CCW'}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      </PageSection>

      <PhotoSection scene={photos.venue} tone="soft">
        <div>
          <SectionHead title="Practical training inside Carpet Cleaners Warehouse" size="md" />
          <p className="mt-6 text-base leading-relaxed text-slate-600 md:text-lg">
            Not a hotel-room lecture. The days happen inside CCW locations so training connects to
            equipment, chemical choices and the questions cleaners ask before they buy or quote.{' '}
            {ccwRoadshowPresenter.value}
          </p>
        </div>
        <ul className="mt-8 border-t border-slate-300">
          {ccwRoadshowFacilityAdvantages.map((item) => (
            <li
              key={item}
              className="border-b border-slate-300 py-5 text-base leading-relaxed text-slate-700"
            >
              {item}
            </li>
          ))}
        </ul>
      </PhotoSection>

      <BusinessOffersCompare offers={getBusinessOffers(now)} currentId="growth-days" />
      <CcwFreeTools heading="CCW dilution tools" />
      <HomeFaqSection
        faqs={pageFaqs}
        title="Before you book"
        lead="Who the days suit, where they run and what they cover."
      />
      <HomeFinalCtaSection
        scene={photos.closing}
        title="Keep learning between events"
        body="Courses run online and at your own pace, so the next sitting is not the only way to start."
      />
    </>
  );
}
