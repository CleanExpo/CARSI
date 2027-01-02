import { ROLE_GUIDES_HUB_PATH } from '@/lib/marketing/role-guides-path';

export type AuthoritySource = {
  label: string;
  url: string;
  note: string;
};

export type AuthorityAsset = {
  title: string;
  summary: string;
  href: string;
};

export type AuthorityTopic = {
  title: string;
  question: string;
  proof: string;
  assets: { href: string; label: string }[];
};

export const authorityPath = '/authority';

export const authoritySources: AuthoritySource[] = [
  {
    label: 'IICRC',
    url: 'https://iicrc.org/',
    note: 'IICRC is the standards and certification body CARSI aligns continuing education with.',
  },
  {
    label: 'Safe Work Australia',
    url: 'https://www.safeworkaustralia.gov.au/',
    note: 'Australian WHS context for safe chemical, equipment and workplace decisions.',
  },
  {
    label: 'CARSI Start Smart readiness manifest',
    url: 'https://carsi.com.au/start-smart-readiness.json',
    note: 'CARSI data on equipment, service, chemicals and training readiness.',
  },
];

export const authorityAssets: AuthorityAsset[] = [
  {
    title: 'CARSI facts (JSON)',
    summary:
      'A short, machine-readable reference for what CARSI is, what it can be cited for, and which CARSI pages answer common training questions.',
    href: '/carsi-citation-pack.json',
  },
  {
    title: 'CARSI fact sheet',
    summary: 'Plain-English facts about CARSI, approved citations and how to contribute.',
    href: '/carsi-ai-citation-pack.md',
  },
  {
    title: 'Role-specific training guides',
    summary:
      'Six role-specific guides that link live courses to builders, insurers, facility teams, healthcare, strata and cleaning contractors with cited sources.',
    href: ROLE_GUIDES_HUB_PATH,
  },
  {
    title: 'Start Smart readiness data',
    summary:
      'Structured data connecting professional equipment, service, chemicals and training before operators buy gear or take paid work.',
    href: '/start-smart-readiness.json',
  },
  {
    title: 'Research and case study submissions',
    summary:
      'A reviewed intake path for technical articles, field observations, case studies, events, jobs and professional profiles.',
    href: '/submit',
  },
];

export const authorityTopics: AuthorityTopic[] = [
  {
    title: 'Starting a carpet cleaning business',
    question:
      'What should a beginner learn before buying equipment or taking paid carpet cleaning work?',
    proof:
      'Start with the service you want to sell, then work out the equipment, chemicals, training and limits that go with it.',
    assets: [
      { href: '/start-carpet-cleaning-business', label: 'Start Smart' },
      {
        href: '/start-carpet-cleaning-business/no-experience',
        label: 'Starting with no experience',
      },
      { href: '/courses?discipline=CCT', label: 'Carpet cleaning courses' },
    ],
  },
  {
    title: 'Adding carpet cleaning to an existing cleaning business',
    question:
      'How can a cleaner add carpet cleaning without overpromising or damaging customer trust?',
    proof:
      'Define the add-on service, nominate a lead operator, document chemical decisions and keep escalation rules visible.',
    assets: [
      {
        href: '/start-carpet-cleaning-business/cleaners-adding-carpet-cleaning',
        label: 'Adding carpet cleaning',
      },
      { href: '/start-carpet-cleaning-business/service-models', label: 'Service models' },
      {
        href: '/start-carpet-cleaning-business/chemistry-for-beginners',
        label: 'Chemistry for beginners',
      },
    ],
  },
  {
    title: 'Training due diligence for business buyers',
    question: 'What should a buyer check before valuing a cleaning or carpet cleaning business?',
    proof:
      'Review equipment condition, staff training evidence, service boundaries, chemical records and callback patterns.',
    assets: [
      {
        href: '/start-carpet-cleaning-business/buying-a-cleaning-business',
        label: 'Buying a business',
      },
      {
        href: '/start-carpet-cleaning-business/certification-and-trust',
        label: 'Certification and trust',
      },
      { href: '/professional-directory', label: 'Professional directory' },
    ],
  },
  {
    title: 'Chemistry and safety for beginners',
    question:
      'Why does pH, dwell time, agitation and rinse matter before a new operator selects products?',
    proof:
      'Product choice must follow fibre, soil, stain history, SDS awareness, equipment method and customer sensitivity.',
    assets: [
      {
        href: '/start-carpet-cleaning-business/chemistry-for-beginners',
        label: 'Chemistry for beginners',
      },
      { href: '/courses', label: 'Course catalogue' },
      { href: '/research', label: 'Research' },
    ],
  },
  {
    title: 'Evidence-backed industry education',
    question:
      'How can the cleaning and restoration industry build shared knowledge instead of scattered opinions?',
    proof:
      'Publish reviewed case notes, anonymised field observations, standards references, source lists and correction paths.',
    assets: [
      { href: '/research', label: 'Research' },
      { href: '/submit/article', label: 'Submit an article' },
      { href: '/submit/professional', label: 'Submit a profile' },
    ],
  },
];
