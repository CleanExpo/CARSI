// JSON-LD Schema Components for SEO/GEO
// Following Schema.org vocabulary for maximum AI engine comprehension
// Note: Using dangerouslySetInnerHTML is the standard pattern for JSON-LD in React.
// Content is server-generated from controlled objects, not user input.

import { CARSI_SOCIAL_PROFILE_URLS } from '@/lib/brand/social-profiles';
import { CARSI_PROVIDER_STATUS } from '@/lib/iicrc/approved-wording';
import { buildFounderPersonSchema } from '@/lib/schema/founder';
import { CARSI_ENTITY, entityAreaServed, entityPostalAddress } from '@/lib/seo/carsi-entity';
import { serializeJsonLd } from '@/lib/seo/json-ld';

interface OrganizationSchemaProps {
  name?: string;
  url?: string;
  logo?: string;
  sameAs?: string[];
}

export function OrganizationSchema({
  name = CARSI_ENTITY.name,
  url = CARSI_ENTITY.url,
  logo = CARSI_ENTITY.logo,
  sameAs = [...CARSI_SOCIAL_PROFILE_URLS],
}: OrganizationSchemaProps) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    '@id': 'https://carsi.com.au/#organization',
    name,
    alternateName: 'Centre for Australian Restoration and Standards Information',
    url,
    logo,
    image: `${url}/og-image.png`,
    legalName: CARSI_ENTITY.legalName,
    // One entity record for schema, footer and /llms.txt (src/lib/seo/carsi-entity.ts).
    description: CARSI_ENTITY.description,
    email: CARSI_ENTITY.email,
    // SAB: postal address only — no street address exposed publicly
    address: entityPostalAddress(),
    // SAB: each AU state and territory, plus New Zealand (DECISIONS #35)
    areaServed: entityAreaServed(),
    knowsAbout: [
      'IICRC certifications',
      'water restoration technician',
      'fire and smoke restoration',
      'carpet cleaning technician',
      'applied structural drying',
      'disaster recovery',
      'restoration standards',
      'insurance claims Australia',
      'building restoration',
    ],
    sameAs,
    // E-E-A-T: name the real person behind CARSI as a resolvable entity.
    founder: buildFounderPersonSchema(),
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: 'support@carsi.com.au',
      url: 'https://carsi.com.au/contact',
      areaServed: [...CARSI_ENTITY.serviceCountries],
      availableLanguage: 'en',
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

interface WebsiteSchemaProps {
  name?: string;
  url?: string;
}

export function WebsiteSchema({
  name = 'CARSI',
  url = 'https://carsi.com.au',
}: WebsiteSchemaProps) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': 'https://carsi.com.au/#website',
    name,
    url,
    publisher: { '@id': 'https://carsi.com.au/#organization' },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${url}/courses?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

interface CourseSchemaProps {
  name: string;
  description: string;
  url: string;
  price?: number;
  /** ISO 8601, e.g. `PT2H`. Build it with `courseDurationIso`. */
  duration?: string;
  educationalLevel?: string;
  teaches?: string[];
  aggregateRating?: { ratingValue: number; reviewCount: number };
  /** Source-grounded descriptive fields from the SEO card. Identity, URL and commerce stay live. */
  authoredCourseJsonLd?: Record<string, unknown>;
  /**
   * The CARSI designation this course awards, e.g. "CARSI Water Restoration Practitioner".
   * Omitted for courses with no registry entry — absent rather than guessed.
   */
  credentialAwarded?: string;
  /**
   * True only for a course approved in data/seed/cec-approvals.json (isCecApprovedCourse).
   * Every other course's credential description names no IICRC (founder ruling, GP-748).
   * Absent means not approved: fail closed.
   */
  cecApproved?: boolean;
  /** Checkout URL for the offer. Defaults to the course page. */
  offerUrl?: string;
}

/**
 * The credential disclaimer, single-sourced. Kept identical to the sentence rendered above the
 * fold on the course page so prose and structured data can never drift apart — drift is how a
 * machine reader ends up with a less careful claim than a human one.
 */
export const CREDENTIAL_DISCLAIMER =
  // The middle clause previously asserted per-course CEC eligibility in prose, and
  // data/seed/cec-approvals.json holds zero approvals — yet this string is emitted in
  // educationalCredentialAwarded JSON-LD, rendered above the fold on every designation
  // course, and reused on public credential-verification records. It named no number, so
  // the schema test (which rejects numeric CEC and provider identifiers) passed it, and it
  // never says "CEC", so the terminology guard's CEC rule did not see it either.
  // Provider standing is true and stays; course-level eligibility now depends on approval.
  'A CARSI-issued credential — not an IICRC certification. ' +
  `${CARSI_PROVIDER_STATUS.replace(/\.$/, '')}; a course displays IICRC CECs only where that course holds IICRC ` +
  'approval. IICRC certification itself is obtained through a school and examination ' +
  'approved by the IICRC.';

/**
 * The credential statement for a course that is NOT CEC-approved (GP-748, founder ruling
 * 21/11/2026: "Drop IICRC entirely"). It says only that this is a CARSI course and credential.
 */
export const CARSI_CREDENTIAL_STATEMENT = 'A CARSI course and a CARSI-issued credential.';

/** The credential sentence for a course page: the GP-704 disclaimer only on a CEC-approved course. */
export function courseCredentialStatement(cecApproved: boolean | undefined): string {
  return cecApproved === true ? CREDENTIAL_DISCLAIMER : CARSI_CREDENTIAL_STATEMENT;
}

function normalizeCoursePrice(price: number | undefined): number | undefined {
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) return undefined;
  return Number(price.toFixed(2));
}

function courseOffer(url: string, price: number | undefined) {
  const normalizedPrice = normalizeCoursePrice(price);
  if (normalizedPrice === undefined) return undefined;

  return {
    '@type': 'Offer',
    url,
    price: normalizedPrice,
    priceCurrency: 'AUD',
    availability: 'https://schema.org/InStock',
    category: normalizedPrice === 0 ? 'Free' : 'Paid',
  };
}

function selfPacedCourseInstance(name: string, url: string, duration?: string | null) {
  const instance: Record<string, unknown> = {
    '@type': 'CourseInstance',
    name: `${name} online self-paced course`,
    courseMode: 'online',
    url,
  };
  // Google requires courseWorkload as an ISO-8601 duration; emit it only when a
  // real duration is known, otherwise omit (free text is ignored/flagged).
  if (duration) {
    instance.courseWorkload = duration;
  }
  return instance;
}

export function CourseSchema({
  name,
  description,
  url,
  price,
  duration,
  educationalLevel,
  teaches,
  aggregateRating,
  credentialAwarded,
  authoredCourseJsonLd,
  cecApproved,
  offerUrl,
}: CourseSchemaProps) {
  const authoredDescription = authoredCourseJsonLd?.description;
  const authoredLanguage = authoredCourseJsonLd?.inLanguage;
  const authoredPrerequisites = authoredCourseJsonLd?.coursePrerequisites;
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name,
    description:
      typeof authoredDescription === 'string' && authoredDescription.trim()
        ? authoredDescription
        : description,
    provider: {
      '@type': 'EducationalOrganization',
      '@id': 'https://carsi.com.au/#organization',
      name: 'CARSI',
      url: 'https://carsi.com.au',
    },
    url,
    inLanguage:
      typeof authoredLanguage === 'string' && authoredLanguage.trim()
        ? authoredLanguage
        : 'en-AU',
  };

  const offer = courseOffer(offerUrl ?? url, price);
  if (offer) {
    schema.offers = offer;
    schema.hasCourseInstance = { ...selfPacedCourseInstance(name, url, duration), offers: offer };
  } else {
    schema.hasCourseInstance = selfPacedCourseInstance(name, url, duration);
  }

  if (typeof authoredPrerequisites === 'string' && authoredPrerequisites.trim()) {
    schema.coursePrerequisites = authoredPrerequisites;
  }

  if (price === 0) schema.isAccessibleForFree = true;

  if (duration) {
    schema.timeRequired = duration;
  }

  if (educationalLevel) {
    schema.educationalLevel = educationalLevel;
  }

  if (teaches && teaches.length > 0) {
    schema.teaches = teaches;
  }

  // Machine-readable credential standing. Two independent blind critics asked the same thing of
  // this page — an insurer or employer must be able to establish what the credential IS without
  // phoning anyone; "honest framing is not the same as auditable standing".
  //
  // Deliberately narrow. It states the issuer (CARSI) and that the award is a CARSI designation,
  // and nothing else. It does NOT assert CEC hours or an IICRC provider/approval number: those
  // are founder-confirmed data, the CEC registry (`data/seed/cec-approvals.json`) is empty and
  // fail-closed, and a fabricated credential claim in structured data is worse than none —
  // machines repeat it without the hedging a human reader would apply.
  if (credentialAwarded) {
    schema.educationalCredentialAwarded = {
      '@type': 'EducationalOccupationalCredential',
      name: credentialAwarded,
      credentialCategory: 'certificate',
      recognizedBy: { '@id': 'https://carsi.com.au/#organization' },
      // The page's own disclaimer, verbatim, carried INTO the machine-readable payload.
      //
      // A blind critic caught the asymmetry: the not-a-certification distinction appeared three
      // times in prose and zero times here. An answer engine or aggregator lifts this node out of
      // the page, and without these two fields it reads as "an occupational credential recognised
      // by CARSI" — which is the one reader whose version of the page nobody had proofread.
      //
      // No new assertion: this is the sentence already published above the fold, and a link to the
      // already-public verification surface. Still no CEC hour count and no IICRC provider number.
      description: courseCredentialStatement(cecApproved),
      url: 'https://carsi.com.au/verify/training-record',
    };
  }

  if (aggregateRating && aggregateRating.reviewCount > 0) {
    schema.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: aggregateRating.ratingValue,
      reviewCount: aggregateRating.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

interface BreadcrumbSchemaProps {
  items: { name: string; url: string }[];
}

export function BreadcrumbSchema({ items }: BreadcrumbSchemaProps) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
    />
  );
}

interface WebPageSchemaProps {
  name: string;
  description: string;
  url: string;
  /** ISO date string for dateModified when claims or approval were last refreshed. */
  dateModified?: string;
}

export function WebPageSchema({ name, description, url, dateModified }: WebPageSchemaProps) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name,
    description,
    url,
    ...(dateModified ? { dateModified } : {}),
    isPartOf: { '@id': 'https://carsi.com.au/#website' },
    publisher: { '@id': 'https://carsi.com.au/#organization' },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
    />
  );
}

interface FAQSchemaProps {
  questions: { question: string; answer: string }[];
}

export function MembershipOfferSchema({
  priceAud,
  url,
  available,
  description,
}: {
  priceAud: number;
  url: string;
  available: boolean;
  description: string;
}) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'CARSI yearly membership',
    description,
    brand: { '@id': 'https://carsi.com.au/#organization' },
    offers: {
      '@type': 'Offer',
      url,
      price: priceAud,
      priceCurrency: 'AUD',
      availability: available ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder',
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
    />
  );
}

export function FAQSchema({ questions }: FAQSchemaProps) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map((q) => ({
      '@type': 'Question',
      name: q.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: q.answer,
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

interface ItemListSchemaProps {
  name: string;
  description?: string;
  items: {
    name: string;
    url: string;
    /** Checkout URL. The course `url` stays the course page. */
    offerUrl?: string;
    description?: string;
    price?: number;
    /** ISO 8601, e.g. `PT2H`. Build it with `courseDurationIso`. */
    duration?: string | null;
    isFree?: boolean;
  }[];
  itemType?: 'Thing' | 'Course';
}

export function ItemListSchema({
  name,
  description,
  items,
  itemType = 'Thing',
}: ItemListSchemaProps) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    description,
    itemListElement: items.map((item, index) => {
      const offer = courseOffer(item.offerUrl ?? item.url, item.price);

      return {
        '@type': 'ListItem',
        position: index + 1,
        item:
          itemType === 'Course'
            ? {
                '@type': 'Course',
                name: item.name,
                description: item.description ?? item.name,
                url: item.url,
                ...(item.isFree !== undefined ? { isAccessibleForFree: item.isFree } : {}),
                ...(offer ? { offers: offer } : {}),
                hasCourseInstance: offer
                  ? { ...selfPacedCourseInstance(item.name, item.url, item.duration), offers: offer }
                  : selfPacedCourseInstance(item.name, item.url, item.duration),
                provider: {
                  '@type': 'EducationalOrganization',
                  '@id': 'https://carsi.com.au/#organization',
                  name: 'CARSI',
                  url: 'https://carsi.com.au',
                },
              }
            : {
                '@type': 'Thing',
                name: item.name,
                url: item.url,
                ...(item.description ? { description: item.description } : {}),
              },
      };
    }),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
    />
  );
}

interface EventSchemaProps {
  name: string;
  description?: string;
  startDate: string; // ISO 8601
  endDate?: string;
  url: string;
  locationName?: string;
  locationAddress?: string;
  locationCity?: string;
  locationState?: string;
  locationLat?: string;
  locationLng?: string;
  isVirtual?: boolean;
  organiserName?: string;
  organiserUrl?: string;
  eventStatus?: string;
  ticketUrl?: string;
  isFree?: boolean;
  image?: string;
  eventType?: string;
}

export function EventSchema({
  name,
  description,
  startDate,
  endDate,
  url,
  locationName,
  locationAddress,
  locationCity,
  locationState,
  locationLat,
  locationLng,
  isVirtual = false,
  organiserName,
  organiserUrl,
  eventStatus = 'EventScheduled',
  ticketUrl,
  isFree,
  image,
  eventType,
}: EventSchemaProps) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name,
    startDate,
    url,
    eventStatus: `https://schema.org/${eventStatus}`,
    eventAttendanceMode: isVirtual
      ? 'https://schema.org/OnlineEventAttendanceMode'
      : 'https://schema.org/OfflineEventAttendanceMode',
    inLanguage: 'en-AU',
    organizer: {
      '@type': 'Organization',
      name: organiserName ?? 'CARSI',
      url: organiserUrl ?? 'https://carsi.com.au',
    },
  };

  if (endDate) schema.endDate = endDate;
  if (description) schema.description = description;
  if (image) schema.image = image;
  if (eventType) schema.additionalType = eventType;

  if (!isVirtual && (locationName || locationCity)) {
    const location: Record<string, unknown> = { '@type': 'Place' };
    if (locationName) location.name = locationName;
    const address: Record<string, unknown> = {
      '@type': 'PostalAddress',
      addressCountry: 'AU',
    };
    if (locationAddress) address.streetAddress = locationAddress;
    if (locationCity) address.addressLocality = locationCity;
    if (locationState) address.addressRegion = locationState;
    location.address = address;
    if (locationLat && locationLng) {
      location.geo = {
        '@type': 'GeoCoordinates',
        latitude: locationLat,
        longitude: locationLng,
      };
    }
    schema.location = location;
  } else if (isVirtual) {
    schema.location = {
      '@type': 'VirtualLocation',
      url: url,
    };
  }

  if (isFree !== undefined) {
    schema.isAccessibleForFree = isFree;
    if (!isFree && ticketUrl) {
      schema.offers = {
        '@type': 'Offer',
        url: ticketUrl,
        availability: 'https://schema.org/InStock',
      };
    }
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

interface JobPostingSchemaProps {
  title: string;
  description: string;
  companyName: string;
  companyUrl?: string;
  datePosted: string;
  validThrough: string;
  employmentType?: string;
  locationCity?: string;
  locationState?: string;
  isRemote?: boolean;
  salaryMin?: number;
  salaryMax?: number;
  applyUrl?: string;
}

export function JobPostingSchema({
  title,
  description,
  companyName,
  companyUrl,
  datePosted,
  validThrough,
  employmentType = 'FULL_TIME',
  locationCity,
  locationState,
  isRemote = false,
  salaryMin,
  salaryMax,
  applyUrl,
}: JobPostingSchemaProps) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title,
    description,
    hiringOrganization: {
      '@type': 'Organization',
      name: companyName,
      ...(companyUrl && { sameAs: companyUrl }),
    },
    datePosted,
    validThrough,
    employmentType,
    jobLocationType: isRemote ? 'TELECOMMUTE' : undefined,
  };

  if (!isRemote && (locationCity || locationState)) {
    schema.jobLocation = {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        addressCountry: 'AU',
        ...(locationCity && { addressLocality: locationCity }),
        ...(locationState && { addressRegion: locationState }),
      },
    };
  }

  if (salaryMin || salaryMax) {
    schema.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: 'AUD',
      value: {
        '@type': 'QuantitativeValue',
        unitText: 'YEAR',
        ...(salaryMin && { minValue: salaryMin }),
        ...(salaryMax && { maxValue: salaryMax }),
      },
    };
  }

  if (applyUrl) schema.url = applyUrl;

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

interface NewsArticleSchemaProps {
  headline: string;
  description?: string;
  url: string;
  image?: string;
  datePublished?: string;
  dateModified?: string;
  authorName?: string;
  publisherName?: string;
  keywords?: string[];
}

export function NewsArticleSchema({
  headline,
  description,
  url,
  image,
  datePublished,
  dateModified,
  authorName,
  publisherName,
  keywords,
}: NewsArticleSchemaProps) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline,
    url,
    inLanguage: 'en-AU',
    publisher: {
      '@type': 'Organization',
      name: publisherName ?? 'CARSI',
      url: 'https://carsi.com.au',
    },
  };

  if (description) schema.description = description;
  if (image) schema.image = image;
  if (datePublished) schema.datePublished = datePublished;
  // Freshness signal: fall back to datePublished when no separate modified date
  // exists (article unchanged since publish — a valid equality per Google).
  if (dateModified ?? datePublished) schema.dateModified = dateModified ?? datePublished;
  if (authorName) {
    schema.author = { '@type': 'Person', name: authorName };
  }
  if (keywords && keywords.length > 0) schema.keywords = keywords.join(', ');

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

interface ArticleSchemaProps {
  headline: string;
  authorName?: string;
  datePublished?: string;
  dateModified?: string;
  url: string;
  image?: string;
  description?: string;
  keywords?: string[];
  articleSection?: string;
}

export function ArticleSchema({
  headline,
  authorName = 'CARSI',
  datePublished = '2026-06-16',
  dateModified,
  url,
  image,
  description,
  keywords,
  articleSection,
}: ArticleSchemaProps) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    '@id': `${url}#article`,
    headline,
    author: {
      '@type': 'Person',
      name: authorName,
      memberOf: { '@id': 'https://carsi.com.au/#organization' },
    },
    publisher: { '@id': 'https://carsi.com.au/#organization' },
    datePublished,
    dateModified: dateModified ?? datePublished,
    mainEntityOfPage: url,
    url,
    inLanguage: 'en-AU',
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['.article-summary', 'h1 + p', '.faq-answer', '.key-takeaway'],
    },
  };

  if (image) {
    schema.image = image;
  }

  if (description) {
    schema.description = description;
  }

  if (keywords && keywords.length > 0) {
    schema.keywords = keywords.join(', ');
  }

  if (articleSection) {
    schema.articleSection = articleSection;
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

// ---- Podcast Schema (UNI-72) ----

interface PodcastSeriesSchemaProps {
  name: string;
  description?: string;
  url: string;
  imageUrl?: string;
  author?: string;
  rssUrl?: string;
}

export function PodcastSeriesSchema({
  name,
  description,
  url,
  imageUrl,
  author,
  rssUrl,
}: PodcastSeriesSchemaProps) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'PodcastSeries',
    name,
    url,
    inLanguage: 'en-AU',
  };

  if (description) schema.description = description;
  if (imageUrl) schema.image = imageUrl;
  if (rssUrl) schema.webFeed = rssUrl;
  if (author) {
    schema.author = { '@type': 'Organization', name: author };
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

interface VideoObjectSchemaProps {
  name: string;
  description?: string;
  thumbnailUrl?: string;
  uploadDate?: string; // ISO 8601
  url: string;
  channelName?: string;
  channelUrl?: string;
}

export function VideoObjectSchema({
  name,
  description,
  thumbnailUrl,
  uploadDate,
  url,
  channelName,
  channelUrl,
}: VideoObjectSchemaProps) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name,
    url,
    inLanguage: 'en-AU',
  };

  if (description) schema.description = description;
  if (thumbnailUrl) schema.thumbnailUrl = thumbnailUrl;
  if (uploadDate) schema.uploadDate = uploadDate;

  if (channelName) {
    schema.author = {
      '@type': 'Organization',
      name: channelName,
      ...(channelUrl && { url: channelUrl }),
    };
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}
