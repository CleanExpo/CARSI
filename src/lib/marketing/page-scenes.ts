export type PageScene = {
  src: string;
  alt: string;
  /** CSS object-position, for a photo whose subject sits off centre. */
  focus?: string;
};

/**
 * The photo for each public page. Every file is already in `public/images/` and listed in
 * `config/media.manifest.json`, so nothing here is new or hot-linked.
 *
 * Never point one at `/courses/<slug>/...`: `proxy.ts` refuses those files to the public unless
 * that course is published (GP-730), so the photo would break.
 *
 * Alt text says what is in the frame and nothing more: no names, no claim that the people shown
 * are CARSI staff, learners or customers.
 */
const PAGE_SCENES = {
  about: {
    src: '/images/courses/team-leadership.webp',
    alt: 'Restoration crew around a table while a team leader explains a job plan',
    focus: '50% 14%',
  },
  courses: {
    src: '/images/courses/intro-drying-techniques.webp',
    alt: 'Technician setting out air movers in a stripped office',
  },
  pathways: {
    src: '/images/courses/communication-skills.webp',
    alt: 'Crew in a training room listening to a presenter',
  },
  contact: {
    src: '/images/courses/administration-course.webp',
    alt: 'Office desk with two screens, folders and a wall planner',
  },
  research: {
    src: '/images/courses/intro-digital-moisture-mapping.webp',
    alt: 'Technician holding a tablet that shows a moisture map',
  },
  news: {
    src: '/images/courses/intro-hvac-drying.webp',
    alt: 'Climate control plant inside a large technical facility',
  },
  jobs: {
    src: '/images/courses/wall-cavity-drying.webp',
    alt: 'Technician fitting drying hoses to a wall cavity',
  },
  youtube: {
    src: '/images/courses/moisture-meter-training.webp',
    alt: 'Gloved hand holding a moisture meter against wall framing',
  },
  ideas: {
    src: '/images/courses/intro-project-management.webp',
    alt: 'Supervisor in a hard hat planning a job on a tablet',
  },
  submit: {
    src: '/images/courses/risk-assessment.webp',
    alt: 'Supervisor writing a checklist on a building site',
  },
  renewal: {
    src: '/images/courses/administration-course.webp',
    alt: 'Office desk with two screens, folders and a wall planner',
  },
  'cec-courses': {
    src: '/images/courses/containment-barriers.webp',
    alt: 'Plastic containment sheeting and an air mover in a doorway',
  },
  resources: {
    src: '/images/courses/whs-awareness.webp',
    alt: 'Workshop with tools and safety gear stored on the wall',
  },
  podcast: {
    src: '/images/courses/emergency-response.webp',
    alt: 'Restoration van open in a suburban street',
  },
  'training-cost': {
    src: '/images/courses/pricing-quoting.webp',
    alt: 'Calculator, paperwork and a tablet on a desk',
  },
  closing: {
    src: '/images/courses/intro-water-extraction.webp',
    alt: 'Technician extracting water from an office floor',
  },
  team: {
    src: '/images/courses/communication-skills.webp',
    alt: 'Crew in a training room listening to a presenter',
  },
  growth: {
    src: '/images/courses/carpet-cleaning-basics.webp',
    alt: 'Technician cleaning commercial carpet in a city office',
  },
  'whole-job': {
    src: '/images/courses/intro-water-damage-restoration.webp',
    alt: 'Technician in blue overalls checking a wall with a moisture meter',
  },
  owner: {
    src: '/images/courses/team-leadership.webp',
    alt: 'Restoration crew around a table while a team leader explains a job plan',
    focus: '50% 14%',
  },
  field: {
    src: '/images/courses/intro-applied-structural-drying.webp',
    alt: 'Air movers and dehumidifiers drying a large stripped floor',
  },
  van: {
    src: '/images/courses/emergency-response.webp',
    alt: 'Restoration van open in a suburban street',
  },
  'drying-room': {
    src: '/images/courses/ventilation-equipment.webp',
    alt: 'Rows of air movers in a warehouse',
  },
  'industry:healthcare': {
    src: '/images/courses/healthcare-cleaning.webp',
    alt: 'Cleaners in protective clothing working in a hospital room',
  },
  'industry:aged-care': {
    src: '/images/courses/wall-cavity-drying.webp',
    alt: 'Technician fitting drying hoses to a wall cavity',
  },
  'industry:childcare': {
    src: '/images/courses/infection-control-childcare.webp',
    alt: 'Bright childcare room with low tables and toys',
  },
  'industry:commercial-cleaning': {
    src: '/images/og/cct-og.webp',
    alt: 'Cleaner using a carpet extractor in an office',
    focus: '50% 14%',
  },
  'industry:construction': {
    src: '/images/courses/risk-assessment.webp',
    alt: 'Supervisor writing a checklist on a building site',
  },
  'industry:data-centres': {
    src: '/images/courses/intro-hvac-drying.webp',
    alt: 'Climate control plant inside a large technical facility',
  },
  'industry:education': {
    src: '/images/courses/school-cleaning.webp',
    alt: 'Cleaners wiping down a school classroom',
  },
  'industry:emergency-management': {
    src: '/images/courses/flood-restoration.webp',
    alt: 'Crew clearing flood water and mud from a house',
  },
  'industry:facility-management': {
    src: '/images/courses/hard-floor-cleaning.webp',
    alt: 'Cleaner running a floor scrubber through a building lobby',
    focus: '50% 14%',
  },
  'industry:food-processing': {
    src: '/images/courses/commercial-kitchen-cleaning.webp',
    alt: 'Cleaners working through a commercial kitchen',
  },
  'industry:government-defence': {
    src: '/images/courses/intro-applied-structural-drying.webp',
    alt: 'Air movers and dehumidifiers drying a large stripped floor',
  },
  'industry:gyms-fitness': {
    src: '/images/courses/gym-cleaning.webp',
    alt: 'Rows of equipment on a gym floor',
  },
  'industry:hospitality': {
    src: '/images/courses/upholstery-cleaning.webp',
    alt: 'Cleaner extracting upholstery in a hotel lounge',
    focus: '50% 14%',
  },
  'industry:insurance': {
    src: '/images/courses/fire-damage-assessment.webp',
    alt: 'Assessor in a hard hat inspecting a burnt-out house',
  },
  'industry:mining': {
    src: '/images/courses/intro-safety-procedures.webp',
    alt: 'Worker in safety gear kneeling on red ground at a remote site',
  },
  'industry:museums-cultural': {
    src: '/images/courses/document-drying.webp',
    alt: 'Wet documents laid out beside drying equipment',
  },
  'industry:ndis-disability': {
    src: '/images/courses/leather-cleaning.webp',
    alt: 'Cleaners working in a bright living room',
  },
  'industry:plumbing-trades': {
    src: '/images/courses/moisture-meter-training.webp',
    alt: 'Gloved hand holding a moisture meter against wall framing',
  },
  'industry:property-management': {
    src: '/images/courses/intro-water-damage-restoration.webp',
    alt: 'Technician in blue overalls checking a wall with a moisture meter',
  },
  'industry:real-estate': {
    src: '/images/courses/intro-carpet-cleaning-drying.webp',
    alt: 'Technician cleaning carpet in a bright office',
  },
  'industry:retail': {
    src: '/images/courses/retail-cleaning.webp',
    alt: 'Cleaners working the aisles of a store after hours',
  },
  'industry:strata': {
    src: '/images/courses/pressure-washing.webp',
    alt: 'Rope access crew washing the facade of an apartment tower',
  },
  'industry:transport-logistics': {
    src: '/images/courses/warehouse-cleaning.webp',
    alt: 'Cleaners scrubbing the floor of a large warehouse',
  },
  'industry:caravan-parks': {
    src: '/images/courses/emergency-response.webp',
    alt: 'Restoration van open in a suburban street',
  },
  'role:nsw-builders': {
    src: '/images/courses/risk-assessment.webp',
    alt: 'Supervisor writing a checklist on a building site',
  },
  'role:insurance-claims-staff': {
    src: '/images/courses/fire-damage-assessment.webp',
    alt: 'Assessor in a hard hat inspecting a burnt-out house',
  },
  'role:facility-managers': {
    src: '/images/courses/intro-hvac-drying.webp',
    alt: 'Climate control plant inside a large technical facility',
  },
  'role:healthcare-facilities': {
    src: '/images/courses/healthcare-cleaning.webp',
    alt: 'Cleaners in protective clothing working in a hospital room',
  },
  'role:property-and-strata-managers': {
    src: '/images/courses/pressure-washing.webp',
    alt: 'Rope access crew washing the facade of an apartment tower',
  },
  'role:commercial-cleaning-contractors': {
    src: '/images/courses/carpet-cleaning-basics.webp',
    alt: 'Technician cleaning commercial carpet in a city office',
  },
  // Shared photos, used beside text and in cards on more than one page.
  'office-plans': {
    src: '/images/courses/starting-a-business.webp',
    alt: 'Person writing plans at a wooden desk with a laptop open',
  },
  'carpet-office': {
    src: '/images/courses/intro-carpet-cleaning-drying.webp',
    alt: 'Technician cleaning carpet in a bright office',
    focus: '88% 50%',
  },
  'rug-wash': {
    src: '/images/courses/rug-cleaning.webp',
    alt: 'Technician washing a patterned rug on a workshop floor',
  },
  upholstery: {
    src: '/images/courses/upholstery-cleaning.webp',
    alt: 'Cleaner extracting upholstery in a hotel lounge',
    focus: '50% 14%',
  },
  'timber-floor': {
    src: '/images/courses/timber-floor-restoration.webp',
    alt: 'Hand holding a moisture meter to a worn timber floor',
  },
  'stone-floor': {
    src: '/images/courses/stone-tile-cleaning.webp',
    alt: 'Cleaner polishing a stone floor beside tall windows',
  },
  'hard-floor': {
    src: '/images/courses/hard-floor-cleaning.webp',
    alt: 'Cleaner running a floor scrubber through a building lobby',
    focus: '50% 14%',
  },
  vehicle: {
    src: '/images/courses/vehicle-detailing.webp',
    alt: 'Technician cleaning the inside of a car in a garage',
  },
  leather: {
    src: '/images/courses/leather-cleaning.webp',
    alt: 'Cleaners working in a bright living room',
  },
  'crew-plan': {
    src: '/images/courses/hoarding-cleanup.webp',
    alt: 'Crew standing in a cluttered living room going over a plan',
    focus: '50% 20%',
  },
  contents: {
    src: '/images/courses/contents-restoration.webp',
    alt: 'Crew sorting and boxing household contents',
    focus: '50% 20%',
  },
  'flood-crew': {
    src: '/images/courses/flood-restoration.webp',
    alt: 'Crew clearing flood water and mud from a house',
  },
  'fire-check': {
    src: '/images/courses/fire-damage-assessment.webp',
    alt: 'Assessor in a hard hat inspecting a burnt-out house',
  },
  thermal: {
    src: '/images/courses/intro-infrared-thermography.webp',
    alt: 'Gloved hand pointing a thermal camera at a wall',
  },
  'slab-test': {
    src: '/images/courses/concrete-moisture-testing.webp',
    alt: 'Technician kneeling to test a concrete slab',
  },
  'moisture-map': {
    src: '/images/courses/intro-digital-moisture-mapping.webp',
    alt: 'Technician holding a tablet that shows a moisture map',
  },
  'drying-office': {
    src: '/images/courses/intro-drying-techniques.webp',
    alt: 'Technician setting out air movers in a stripped office',
  },
  subfloor: {
    src: '/images/courses/subfloor-drying.webp',
    alt: 'Drying hoses run into an open subfloor',
  },
  'tower-glass': {
    src: '/images/courses/glass-cleaning.webp',
    alt: 'Rope access cleaners on a glass tower',
  },
  'city-windows': {
    src: '/images/courses/window-cleaning.webp',
    alt: 'Window cleaner working on a city tower',
  },
  'laptop-desk': {
    src: '/images/courses/marketing-course.webp',
    alt: 'Laptop and phone showing charts on a desk at dusk',
  },
  quoting: {
    src: '/images/courses/pricing-quoting.webp',
    alt: 'Calculator, paperwork and a tablet on a desk',
  },
  presenter: {
    src: '/images/courses/communication-skills.webp',
    alt: 'Crew in a training room listening to a presenter',
  },
  supervisor: {
    src: '/images/courses/intro-project-management.webp',
    alt: 'Supervisor in a hard hat planning a job on a tablet',
  },
  documents: {
    src: '/images/courses/document-drying.webp',
    alt: 'Wet documents laid out beside drying equipment',
  },
  clinic: {
    src: '/images/courses/healthcare-cleaning.webp',
    alt: 'Cleaners in protective clothing working in a hospital room',
  },
} as const satisfies Record<string, PageScene>;

export type PageSceneKey = keyof typeof PAGE_SCENES;

export const PAGE_SCENE_LIST = Object.entries(PAGE_SCENES).map(([key, scene]) => ({
  key,
  ...scene,
}));

export function getPageScene(key: PageSceneKey): PageScene {
  return PAGE_SCENES[key];
}

/** The scene for an industry page, or null for an industry without a photo. */
export function getIndustryScene(slug: string): PageScene | null {
  const key = `industry:${slug}`;
  return key in PAGE_SCENES ? PAGE_SCENES[key as PageSceneKey] : null;
}

/** The scene for a role guide. A new guide without its own photo gets the training-room one. */
export function roleGuideSceneKey(slug: string): PageSceneKey {
  const key = `role:${slug}`;
  return key in PAGE_SCENES ? (key as PageSceneKey) : 'team';
}

/** Photo for a card that links to another public page, so the card shows what is behind it. */
const SCENE_BY_HREF: Record<string, PageSceneKey> = {
  '/about': 'about',
  '/authority': 'thermal',
  '/calendar': 'presenter',
  '/ccw-training': 'office-plans',
  '/contact': 'office-plans',
  '/courses': 'drying-office',
  '/events/ccw-roadshow': 'van',
  '/for': 'supervisor',
  '/ideas': 'crew-plan',
  '/iicrc-cec-courses': 'slab-test',
  '/industries': 'tower-glass',
  '/jobs': 'jobs',
  '/news': 'news',
  '/pathways': 'whole-job',
  '/podcast': 'van',
  '/pricing': 'quoting',
  '/registrant-hub': 'documents',
  '/research': 'moisture-map',
  '/resources': 'resources',
  '/restoration-training-cost-australia': 'quoting',
  '/start-carpet-cleaning-business': 'carpet-office',
  '/submit': 'submit',
  '/testimonials': 'flood-crew',
  '/workshops/carpet-cleaning': 'rug-wash',
  '/youtube': 'youtube',
};

export function sceneForHref(href: string): PageScene {
  const path = href.split(/[?#]/)[0];
  const industry = path.match(/^\/industries\/([^/]+)$/);
  return (
    (industry ? getIndustryScene(industry[1]) : null) ??
    getPageScene(SCENE_BY_HREF[path] ?? 'field')
  );
}
