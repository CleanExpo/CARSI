import type { Metadata } from 'next';

import { ContactForm, type ContactLeadContext } from '@/components/contact/ContactForm';
import { PageHero } from '@/components/marketing/page/PageHero';
import { PhotoCards } from '@/components/marketing/page/PagePhoto';
import { sceneForHref } from '@/lib/marketing/page-scenes';
import { PageSection, PANEL_TITLE, PANEL_WHITE } from '@/components/marketing/page/PageSection';
import { CARSI_SOCIAL_PROFILES } from '@/lib/brand/social-profiles';
import { resolveCcwInterestPageUrl } from '@/lib/marketing/ccw-roadshow';
import { APPROVED_FOR_IICRC_CECS } from '@/lib/iicrc/approved-wording';

type ContactPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function cleanParam(value: string | undefined, maxLength = 120) {
  return value?.replace(/[<>]/g, '').trim().slice(0, maxLength) || undefined;
}

function buildLeadContext(
  params: Awaited<ContactPageProps['searchParams']>
): ContactLeadContext | undefined {
  const source = cleanParam(firstParam(params.source), 48);
  const topic = cleanParam(firstParam(params.topic), 160);
  const pathway = cleanParam(firstParam(params.pathway), 80);
  const intent = cleanParam(firstParam(params.intent), 80);

  if (!source && !topic && !pathway && !intent) {
    return undefined;
  }

  if (source === 'facility-management') {
    return {
      source,
      topic: topic ?? 'team seats for hospital, aged-care or hotel crews',
      pageUrl: '/industries/facility-management',
      initialMessage:
        'Hi CARSI, I would like to start team seats for crews who work hospital, aged-care or hotel sites. Please use the published team prices on the pricing page.',
    };
  }

  if (source === 'ccw-roadshow') {
    const city = cleanParam(firstParam(params.city), 24);
    return {
      source,
      topic,
      pageUrl: resolveCcwInterestPageUrl(city),
      initialMessage: `Hi CARSI, please let me know when ${topic ?? 'the next CARSI roadshow training dates'} are confirmed.`,
    };
  }

  if (source === 'professional-directory' && intent === 'directory-notify') {
    return {
      source,
      topic,
      intent,
      pageUrl: '/professional-directory',
      initialMessage:
        'Hi CARSI — please add me to the notification list for when the NRPG-verified professional directory goes live on carsi.com.au.',
      variant: 'directory-notify',
    };
  }

  const pathwayText = pathway
    ? ` from the ${pathway.replaceAll('-', ' ')} Start Smart pathway`
    : '';
  const topicText = topic ? ` about ${topic}` : '';

  return {
    source,
    topic,
    pathway,
    intent,
    pageUrl: pathway
      ? `/start-carpet-cleaning-business/${pathway}`
      : '/start-carpet-cleaning-business',
    initialMessage: `Hi CARSI, I would like help${topicText}${pathwayText}.`,
  };
}

export async function generateMetadata({ searchParams }: ContactPageProps): Promise<Metadata> {
  const params = await searchParams;
  const intent = cleanParam(firstParam(params.intent), 80);
  const source = cleanParam(firstParam(params.source), 48);

  if (source === 'professional-directory' && intent === 'directory-notify') {
    return {
      title: 'Notify Me — Professional Directory',
      description:
        'Join the CARSI professional directory launch list. We will email you when verified NRPG listings go live.',
    };
  }

  return {
    title: 'Contact — Cleaning and Restoration Science Institute',
    description: `Get in touch with CARSI for course enquiries, membership support, or questions about courses ${APPROVED_FOR_IICRC_CECS}.`,
  };
}

export default async function ContactPage({ searchParams }: ContactPageProps) {
  const leadContext = buildLeadContext(await searchParams);
  const isDirectoryNotify = leadContext?.variant === 'directory-notify';

  return (
    <>
      <PageHero
        scene="office-plans"
        inset="van"
        title={isDirectoryNotify ? 'Join the launch list' : 'Contact CARSI'}
        lead={
          isDirectoryNotify
            ? 'Leave your details and we will notify you when verified NRPG professional listings go live on CARSI.'
            : 'Have a question about courses, membership, IICRC CECs, or team training? Send the details and CARSI support will route it to the right conversation.'
        }
      />

      <PageSection tone="soft">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-20">
          <div className={`${PANEL_WHITE} md:p-12`}>
            <ContactForm leadContext={leadContext} />
          </div>

          <div className="space-y-10 text-base leading-relaxed text-slate-600">
            {leadContext ? (
              <div>
                <h2 className={PANEL_TITLE}>
                  {leadContext.source === 'professional-directory'
                    ? 'Directory enquiry'
                    : leadContext.source === 'facility-management'
                      ? 'Team seats enquiry'
                      : leadContext.source === 'ccw-roadshow'
                        ? 'CCW training enquiry'
                        : 'Start Smart enquiry'}
                </h2>
                <p className="mt-3">
                  {leadContext.source === 'professional-directory'
                    ? 'This enquiry is tagged for the professional directory launch list.'
                    : leadContext.source === 'facility-management'
                      ? 'This enquiry is tagged for team seats on hospital, aged-care or hotel contracts.'
                      : leadContext.source === 'ccw-roadshow'
                        ? 'This enquiry is tagged for the next CARSI roadshow training dates.'
                        : 'This enquiry includes the source, topic and pathway so CARSI can quickly see what guidance you need.'}
                </p>
              </div>
            ) : null}

            <div>
              <h2 className={PANEL_TITLE}>Need an answer now?</h2>
              <p className="mt-3">
                Ask Margot, our online assistant. Look for the{' '}
                <span className="font-semibold text-slate-900">Ask Margot</span> button in the
                bottom-right corner of every page. Prefer to write? Use the form and CARSI support
                will reply by email.
              </p>
            </div>

            <div>
              <h2 className={PANEL_TITLE}>Postal address</h2>
              <p className="mt-3">
                PO Box 4309
                <br />
                Forest Lake QLD 4078
                <br />
                Australia
              </p>
            </div>

            <div>
              <h2 className={PANEL_TITLE}>Follow CARSI</h2>
              <ul className="mt-2 flex flex-wrap gap-x-6">
                {CARSI_SOCIAL_PROFILES.map((social) => (
                  <li key={social.id}>
                    <a
                      href={social.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center font-semibold text-[#146fc2] underline-offset-4 hover:underline"
                    >
                      {social.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </PageSection>

      <PageSection title="You might find it here first">
        <PhotoCards
          items={[
            { href: '/courses', title: 'Courses', body: 'What each one covers and what it costs.' },
            {
              href: '/pricing',
              title: 'Pricing',
              body: 'Single courses, membership and team seats.',
            },
            {
              href: '/industries',
              title: 'Industries',
              body: 'Training for the sites your crew works on.',
            },
          ].map((item) => ({ ...item, photo: sceneForHref(item.href) }))}
        />
      </PageSection>
    </>
  );
}
