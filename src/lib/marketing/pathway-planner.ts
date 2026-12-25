import { INDIVIDUAL_MEMBERSHIP } from '@/lib/lms/membership-prices';

export const roles = [
  {
    name: 'Office & administration',
    task: 'Take a first call',
    practice:
      'Write down what the caller saw. Keep that separate from what the technician still needs to check. Name the person who will call back.',
    course: 'introduction-to-water-damage-restoration',
    next: 'introduction-to-project-management-for-water-losses',
  },
  {
    name: 'Field technician',
    task: 'Make a reading repeatable',
    practice:
      'Mark a point on a room sketch. Record the material, instrument, setting and units. Ask a colleague to find the same point without your help.',
    course: 'moisture-meters-readings-and-dry-standards',
    next: 'introduction-to-digital-moisture-mapping',
  },
  {
    name: 'Supervisor or project manager',
    task: 'Review a scope',
    practice:
      'List urgent actions separately from follow-up visits and monitoring. Flag any decision that depends on access beneath a floor. Assign an owner and review date.',
    course: 'introduction-to-project-management-for-water-losses',
    next: 'introduction-to-water-damage-estimating',
  },
  {
    name: 'Business owner',
    task: 'Check a team handover',
    practice:
      'Give two people the same fictional file. Compare what each would quote, which evidence supports it and what is still unknown.',
    course: 'introduction-to-water-damage-estimating',
    next: 'introduction-to-project-management-for-water-losses',
  },
] as const;

export const readiness = [
  {
    label: 'I need an example',
    action:
      'Start with a fictional kitchen leak. Only the visible flooring was checked. List what you know and what you need to ask.',
  },
  {
    label: 'I can do it with guidance',
    action:
      'Try the exercise with a supervisor. Ask which statement needs more evidence and revise it together.',
  },
  {
    label: 'I can do it on my own',
    action:
      'Ask a colleague to review your example without you in the room. Can they identify the next action and who owns it?',
  },
] as const;

export const courseSlugs = [...new Set(roles.flatMap((r) => [r.course, r.next]))];
export type PublishedOption = { slug: string; title: string };
export function recommend(
  role: (typeof roles)[number],
  independent: boolean,
  courses: PublishedOption[]
) {
  if (!role || !Array.isArray(courses)) return [];
  const order = independent ? [role.next, role.course] : [role.course, role.next];
  return [...new Set(order)]
    .filter((slug) => typeof slug === 'string' && courseSlugs.includes(slug))
    .map((slug) =>
      courses.find(
        (c) =>
          c?.slug === slug &&
          typeof c.title === 'string' &&
          /[\p{L}\p{N}]/u.test(c.title.replace(/\p{Default_Ignorable_Code_Point}/gu, ''))
      )
    )
    .filter((c): c is PublishedOption => !!c);
}

export const fields = {
  quote: 'Course fees',
  exam: 'Exams and materials',
  travel: 'Travel, meals and accommodation',
  externalHours: 'External training and travel hours',
  onlineHours: 'Online learning hours',
  rate: 'Hourly cost of paid time',
  practice: 'Extra practice or supervision costs for online learning',
} as const;
export type Budget = Record<keyof typeof fields, string>;
export const startBudget: Budget = {
  quote: '',
  exam: '0',
  travel: '0',
  externalHours: '0',
  onlineHours: '0',
  rate: '0',
  practice: '0',
};

// Parse fixed-point AUD and hours independently. Zero is intentional, a missing quote is not.
export function hundredths(input: string) {
  if (typeof input !== 'string' || !/^0*\d{1,6}(?:\.\d{1,2})?$/.test(input.trim())) return null;
  const [whole, part = ''] = input.trim().split('.');
  return Number(whole) * 100 + Number(part.padEnd(2, '0'));
}
export function budgetEstimate(input: Budget) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const cents = {} as Record<keyof Budget, number>;
  for (const field of Object.keys(fields) as (keyof Budget)[]) {
    const n = hundredths(input[field]);
    if (n === null || (field.endsWith('Hours') && n > 876000)) return null;
    cents[field] = n;
  }
  return {
    annual:
      INDIVIDUAL_MEMBERSHIP.amountCents +
      cents.practice +
      Math.round((cents.rate * cents.onlineHours) / 100),
    external:
      cents.quote +
      cents.exam +
      cents.travel +
      Math.round((cents.rate * cents.externalHours) / 100),
  };
}
