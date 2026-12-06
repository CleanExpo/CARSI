/**
 * Single source of truth for admin shell navigation and workflow summaries (P2 admin IA).
 * Sub-routes (e.g. /admin/users/[id]) inherit active state via `matchPrefixes`.
 */

export const FACILITY_COURSE_ADMIN_ID = '6011d465-1981-487b-84e3-a53b10a2bd07';

export type AdminNavGroupId =
  | 'command'
  | 'learners'
  | 'catalogue'
  | 'revenue'
  | 'compliance'
  | 'communications'
  | 'coaching'
  | 'insights';

export type AdminNavGroup = {
  id: AdminNavGroupId;
  label: string;
};

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  { id: 'command', label: 'Command' },
  { id: 'learners', label: 'Learners' },
  { id: 'catalogue', label: 'Catalogue' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'compliance', label: 'Compliance' },
  { id: 'communications', label: 'Communications' },
  { id: 'coaching', label: 'Coaching ops' },
  { id: 'insights', label: 'Insights' },
];

export type AdminNavItem = {
  group: AdminNavGroupId;
  href: string;
  label: string;
  /** Primary job-to-be-done — used in docs and dashboard ops queue. */
  task: string;
  matchPrefixes: string[];
  /** When set, pathname matching these prefixes does not activate this item. */
  excludePrefixes?: string[];
  newTab?: boolean;
  /** Shown on admin overview as an operational shortcut. */
  opsQueue?: boolean;
};

function courseActive(pathname: string): boolean {
  if (!pathname.startsWith('/admin/courses')) return false;
  return !pathname.startsWith(`/admin/courses/${FACILITY_COURSE_ADMIN_ID}`);
}

function facilityActive(pathname: string): boolean {
  return pathname.startsWith(`/admin/courses/${FACILITY_COURSE_ADMIN_ID}`);
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  {
    group: 'command',
    href: '/admin',
    label: 'Overview',
    task: 'See revenue, funnel, and attention queues; jump into learner segments.',
    matchPrefixes: [],
    excludePrefixes: undefined,
  },
  {
    group: 'learners',
    href: '/admin/users',
    label: 'Users',
    task: 'Find a learner, check spend and progress, open detail for enrollments and certs.',
    matchPrefixes: ['/admin/users'],
  },
  {
    group: 'catalogue',
    href: '/admin/courses',
    label: 'Courses',
    task: 'Publish, price, and curate catalogue courses; bulk actions with confirm dialogs.',
    matchPrefixes: ['/admin/courses'],
    excludePrefixes: [`/admin/courses/${FACILITY_COURSE_ADMIN_ID}`],
  },
  {
    group: 'catalogue',
    href: `/admin/courses/${FACILITY_COURSE_ADMIN_ID}`,
    label: 'Facility',
    task: 'Fast path to the Facility course record and curriculum.',
    matchPrefixes: [`/admin/courses/${FACILITY_COURSE_ADMIN_ID}`],
  },
  {
    group: 'coaching',
    href: '/ccw-training',
    label: 'Business Coaching',
    task: 'Public coaching marketing page (opens in new tab; keeps admin session).',
    matchPrefixes: [],
    newTab: true,
  },
  {
    group: 'revenue',
    href: '/admin/discounts',
    label: 'Discounts',
    task: 'Create and retire promo codes tied to checkout.',
    matchPrefixes: ['/admin/discounts'],
  },
  {
    group: 'revenue',
    href: '/admin/yearly-membership',
    label: 'Yearly Membership',
    task: 'Grant or adjust annual membership entitlements.',
    matchPrefixes: ['/admin/yearly-membership'],
  },
  {
    group: 'revenue',
    href: '/admin/unfulfilled-payments',
    label: 'Unfulfilled Payments',
    task: 'Reconcile Stripe checkouts that did not create enrollments.',
    matchPrefixes: ['/admin/unfulfilled-payments'],
    opsQueue: true,
  },
  {
    group: 'compliance',
    href: '/admin/iicrc-cec',
    label: 'IICRC CEC',
    task: 'Process CEC submissions, notes, and inbound replies.',
    matchPrefixes: ['/admin/iicrc-cec'],
    opsQueue: true,
  },
  {
    group: 'compliance',
    href: '/admin/practical-assessments',
    label: 'Assessments',
    task: 'Review practical submissions and manage assessment definitions.',
    matchPrefixes: ['/admin/practical-assessments'],
    opsQueue: true,
  },
  {
    group: 'communications',
    href: '/admin/contacts',
    label: 'Contacts',
    task: 'Inbox for site enquiries; draft, approve, and send replies.',
    matchPrefixes: ['/admin/contacts'],
    opsQueue: true,
  },
  {
    group: 'communications',
    href: '/admin/marketing',
    label: 'Marketing',
    task: 'Trigger operational marketing email sends (permission-gated).',
    matchPrefixes: ['/admin/marketing'],
  },
  {
    group: 'coaching',
    href: '/admin/business-coaching',
    label: 'Owner Circle',
    task: 'Manage business coaching memberships and owner-circle roster.',
    matchPrefixes: ['/admin/business-coaching'],
  },
  {
    group: 'coaching',
    href: '/admin/coaching-chapters',
    label: 'Coach chapters',
    task: 'Structure coaching content by chapter.',
    matchPrefixes: ['/admin/coaching-chapters'],
  },
  {
    group: 'coaching',
    href: '/admin/coaching-members',
    label: 'Coaching members',
    task: 'Member workspace, onboarding, and entitlements.',
    matchPrefixes: ['/admin/coaching-members'],
  },
  {
    group: 'coaching',
    href: '/admin/coaching-actions',
    label: 'Coaching approvals',
    task: 'Approve or reject proposed coach actions.',
    matchPrefixes: ['/admin/coaching-actions'],
    opsQueue: true,
  },
  {
    group: 'coaching',
    href: '/admin/coaching-learning-paths',
    label: 'Learning paths',
    task: 'Edit coaching learning path sequences.',
    matchPrefixes: ['/admin/coaching-learning-paths'],
  },
  {
    group: 'coaching',
    href: '/admin/coaching-monthly-review',
    label: 'Monthly reviews',
    task: 'Run monthly coaching review workflow.',
    matchPrefixes: ['/admin/coaching-monthly-review'],
  },
  {
    group: 'coaching',
    href: '/admin/coaching-questions',
    label: 'Coach questions',
    task: 'Curate Ask Coach knowledge and prompts.',
    matchPrefixes: ['/admin/coaching-questions'],
  },
  {
    group: 'coaching',
    href: '/admin/coaching-knowledge',
    label: 'Coach knowledge base',
    task: 'Upload and manage coaching corpus documents.',
    matchPrefixes: ['/admin/coaching-knowledge'],
  },
  {
    group: 'coaching',
    href: '/admin/coaching-accountability',
    label: 'Member accountability',
    task: 'Track member commitments and follow-through.',
    matchPrefixes: ['/admin/coaching-accountability'],
  },
  {
    group: 'coaching',
    href: '/admin/ccw-roadshow',
    label: 'CCW Roadshow',
    task: 'Roadshow sign-ins, tokens, comp membership, calendar sync.',
    matchPrefixes: ['/admin/ccw-roadshow'],
  },
  {
    group: 'insights',
    href: '/admin/analytics',
    label: 'Analytics',
    task: 'Cohort and funnel reporting for leadership.',
    matchPrefixes: ['/admin/analytics'],
  },
  {
    group: 'insights',
    href: '/admin/retention',
    label: 'Retention',
    task: 'Aggregate activation, return, and completion rates (no PII).',
    matchPrefixes: ['/admin/retention'],
  },
];

/** Overview is active only on the exact dashboard path. */
export function isAdminNavItemActive(pathname: string, item: AdminNavItem): boolean {
  if (item.href === '/admin') {
    return pathname === '/admin';
  }
  if (item.href === '/admin/courses' && item.label === 'Courses') {
    return courseActive(pathname);
  }
  if (item.label === 'Facility') {
    return facilityActive(pathname);
  }
  if (item.newTab && item.matchPrefixes.length === 0) {
    return false;
  }
  const hit = item.matchPrefixes.some((p) => pathname.startsWith(p));
  if (!hit) return false;
  if (item.excludePrefixes?.some((p) => pathname.startsWith(p))) return false;
  return true;
}

export const ADMIN_OPS_QUEUE_ITEMS = ADMIN_NAV_ITEMS.filter((i) => i.opsQueue);

export function adminNavItemsByGroup(): { group: AdminNavGroup; items: AdminNavItem[] }[] {
  return ADMIN_NAV_GROUPS.map((group) => ({
    group,
    items: ADMIN_NAV_ITEMS.filter((i) => i.group === group.id),
  })).filter((g) => g.items.length > 0);
}