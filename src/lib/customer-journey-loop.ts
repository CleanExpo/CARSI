import type { LucideIcon } from 'lucide-react';
import {
  Award,
  BadgeCheck,
  BookOpenCheck,
  Building2,
  ClipboardCheck,
  Compass,
  GraduationCap,
  RefreshCw,
  Route,
  ShieldCheck,
  Users,
} from 'lucide-react';

export type JourneyLoopStage = {
  id: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

export const customerJourneyLoopStages: JourneyLoopStage[] = [
  {
    id: 'discover',
    title: 'Discover',
    description:
      'Tell us your goal, the job in front of you, your team’s needs or your CEC deadline.',
    icon: Compass,
  },
  {
    id: 'choose',
    title: 'Choose',
    description: 'Get the shortest course or pathway that fits.',
    icon: Route,
  },
  {
    id: 'enrol',
    title: 'Enrol',
    description: 'See individual and team access options before you pay.',
    icon: ClipboardCheck,
  },
  {
    id: 'start',
    title: 'Start',
    description: 'Go straight to the first useful lesson.',
    icon: BookOpenCheck,
  },
  {
    id: 'return',
    title: 'Return',
    description: 'Your dashboard takes you back to the first lesson you have not finished.',
    icon: RefreshCw,
  },
  {
    id: 'credential',
    title: 'Credential',
    description:
      'Get a verifiable certificate, with CEC evidence where the course holds an IICRC approval.',
    icon: Award,
  },
  {
    id: 'next',
    title: 'Next',
    description: 'See the next course, team rollout or renewal step.',
    icon: BadgeCheck,
  },
];

export type PathwayAdvisorOption = {
  id: string;
  label: string;
  eyebrow: string;
  title: string;
  summary: string;
  bestFor: string[];
  recommendedDisciplines: string[];
  firstAction: string;
  nextStep: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref: string;
  secondaryLabel: string;
  icon: LucideIcon;
};

export const pathwayAdvisorOptions: PathwayAdvisorOption[] = [
  {
    id: 'new-operator',
    label: 'New operator',
    eyebrow: 'Start here',
    title: 'Build the carpet cleaning baseline first',
    summary:
      'For starters, side-hustle operators, and cleaners adding carpet cleaning who need language, risk awareness, quoting confidence, and a practical first training path.',
    bestFor: [
      'No-experience starters',
      'Cleaners adding carpet cleaning',
      'Business buyers doing due diligence',
    ],
    recommendedDisciplines: ['CCT', 'WRT', 'OCT'],
    firstAction:
      'Read the Start Smart guide, then enrol in the first carpet cleaning or water-risk course.',
    nextStep: 'Finish the first lesson within a few days, then choose your first service niche.',
    primaryHref: '/start-carpet-cleaning-business',
    primaryLabel: 'Start Smart guide',
    secondaryHref: '/courses?discipline=CCT',
    secondaryLabel: 'Browse carpet courses',
    icon: GraduationCap,
  },
  {
    id: 'cec-renewal',
    label: 'CEC renewal',
    eyebrow: 'Fastest path',
    title: 'Earn CECs with a course the IICRC has approved',
    summary:
      'For certified technicians who already know the trade and need a clean route to continuing education, proof, and renewal evidence.',
    bestFor: [
      'IICRC-certified technicians',
      'Busy restoration staff',
      'Learners with an expiry date',
    ],
    recommendedDisciplines: ['WRT', 'ASD', 'AMRT', 'FSRT', 'OCT', 'CRT', 'CCT'],
    firstAction:
      'Pick a course with a current IICRC CEC approval, enrol, complete the required modules, then download certificate evidence.',
    nextStep:
      'Work through the required modules at your own pace, then download your certificate as renewal evidence.',
    primaryHref: '/iicrc-cec-courses',
    primaryLabel: 'See courses with a CEC approval',
    secondaryHref: '/pricing',
    secondaryLabel: 'View access options',
    icon: Award,
  },
  {
    id: 'water-restoration',
    label: 'Water damage',
    eyebrow: 'Restoration path',
    title: 'Move from water response into drying competence',
    summary:
      'For technicians and companies handling leaks, floods, wet building materials, drying decisions, and insurer-facing documentation.',
    bestFor: ['Restoration technicians', 'Property maintenance teams', 'Insurance repair networks'],
    recommendedDisciplines: ['WRT', 'ASD', 'AMRT'],
    firstAction:
      'Start with water damage fundamentals, then add structural drying and microbial risk awareness.',
    nextStep:
      'Once the water damage fundamentals are done, move on to structural drying and mould remediation.',
    primaryHref: '/courses?discipline=WRT',
    primaryLabel: 'Browse water damage courses',
    secondaryHref: '/courses?discipline=ASD',
    secondaryLabel: 'Add drying courses',
    icon: ShieldCheck,
  },
  {
    id: 'team-owner',
    label: 'Team owner',
    eyebrow: 'Team rollout',
    title: 'Give the team one operating language',
    summary:
      'For owners and managers who need seat access, staff assignment, shared standards, progress visibility, and fewer knowledge gaps on jobs.',
    bestFor: ['Restoration companies', 'Commercial cleaning teams', 'Multi-site operators'],
    recommendedDisciplines: ['WRT', 'CCT', 'OCT', 'AMRT'],
    firstAction: 'Choose team access, assign the first course, and review progress weekly.',
    nextStep: 'Each week, check seats used, courses started and courses finished across the team.',
    primaryHref: '/pricing',
    primaryLabel: 'Compare team access',
    secondaryHref: '/contact?subject=team-training-pathway',
    secondaryLabel: 'Ask about team rollout',
    icon: Users,
  },
  {
    id: 'facility-risk',
    label: 'Facility risk',
    eyebrow: 'Industry teams',
    title: 'Train maintenance teams before a site incident',
    summary:
      'For healthcare, hospitality, education, aged care, logistics, and facility teams facing water, mould, odour, carpet, or downtime risk.',
    bestFor: ['Facility managers', 'Hotel and healthcare teams', 'Education and logistics sites'],
    recommendedDisciplines: ['WRT', 'AMRT', 'OCT', 'CRT'],
    firstAction:
      'Choose the industry risk, then enrol the team in the matching first-response course set.',
    nextStep:
      'When the first staff member finishes, assign the same first course to the rest of the team.',
    primaryHref: '/industries',
    primaryLabel: 'Explore industries',
    secondaryHref: '/courses?discipline=WRT',
    secondaryLabel: 'Start with water damage',
    icon: Building2,
  },
];
