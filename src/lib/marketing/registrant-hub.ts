/**
 * Registrant Hub (`/registrant-hub`) — every fact the page states, in one place.
 *
 * The page serves IICRC registrants, the firms that employ them, education providers and
 * people checking who to hire, in Australia and New Zealand. Three rules govern it:
 *
 * 1. Every IICRC rule quoted here was read off iicrc.org on CHECKED_ON and carries its
 *    source URL, so a reader can confirm it and an agent can re-check it. Rules change;
 *    the page always tells the reader to confirm with the IICRC before renewing.
 * 2. CARSI is an IICRC Approved CEC Provider and nothing more. The page uses the wording
 *    from `src/lib/iicrc/approved-wording.ts`, shows no IICRC logo, never says CARSI
 *    submits anything to the IICRC for a registrant, and never ranks or recommends an
 *    instructor or school (the IICRC itself does not).
 * 3. Standards appear by name, edition and publication date only, read from
 *    `src/lib/iicrc/standards.ts`. No standard text is reproduced or summarised.
 */
import { AU_ADOPTIONS, IICRC_STANDARDS, type IicrcStandard } from '@/lib/iicrc/standards';
import { CARSI_PROVIDER_STATUS, IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';

export const REGISTRANT_HUB_PATH = '/registrant-hub';

/** The date every IICRC rule below was last read at its source. */
export const CHECKED_ON = '9 December 2026';

export const IICRC_SOURCES = {
  /** "14 CECs (hours) every four years" for certified technicians. */
  technicianFaq: 'https://iicrc.org/?p=2428',
  /** "Master and Inspector Certifications require 14 CECs (hours) every two years." */
  generalFaq: 'https://iicrc.org/iicrcfaqs/',
  /** Australian FAQ: annual fee, email CEC certificates to renewals, technician's responsibility. */
  australiaFaq: 'https://iicrc.org/ausfaqs/',
  /** The IICRC's own search for Certified Firms and technicians. */
  globalLocator: 'https://iicrc.org/IICRCGlobalLocator',
  /** What a Certified Firm is. */
  certifiedFirm: 'https://iicrc.org/certifiedfirmverification/',
  /** Standards list and status updates, including public reviews. */
  standards: 'https://iicrc.org/iicrcstandards',
  standardsFaq: 'https://iicrc.org/iicrcstandardsfaqs/',
} as const;

export const IICRC_RENEWALS_EMAIL = 'renewals@iicrcnet.org';

export type CertificationLevel = 'technician' | 'master-or-inspector';

/** IICRC continuing-education requirement per level, as published (see sources). */
export const CEC_REQUIREMENTS: Record<
  CertificationLevel,
  { label: string; cecs: number; years: number; source: string }
> = {
  technician: {
    label: 'Technician certification renewal',
    cecs: 14,
    years: 4,
    source: IICRC_SOURCES.technicianFaq,
  },
  'master-or-inspector': {
    label: 'Master or Inspector certification renewal',
    cecs: 14,
    years: 2,
    source: IICRC_SOURCES.generalFaq,
  },
};

export type RenewalPlan = {
  level: CertificationLevel;
  required: number;
  /** Hours entered, rounded DOWN to 0.1, so a partial hour never counts as complete. */
  logged: number;
  remaining: number;
  /** ISO date (YYYY-MM-DD) the current CEC cycle ends. */
  dueDate: string;
  /** Whole days from `today` to the due date; negative once it has passed. */
  daysLeft: number;
  /** CEC hours a month needed from today to finish on time: 0 when already met, null when
   *  less than a month is left (a monthly pace would mislead). */
  perMonth: number | null;
  status: 'met' | 'on-track' | 'due-soon' | 'overdue';
};

/** Why `planRenewal` refused an input; the planner shows a message for each. */
export type RenewalProblem =
  'level' | 'today' | 'cycle-start' | 'cycle-start-future' | 'hours-missing' | 'hours';

/** Years the planner accepts, so every date it prints stays in YYYY-MM-DD. */
export const RENEWAL_MIN_YEAR = 1900;
export const RENEWAL_MAX_YEAR = 2999;
/** Largest hours figure accepted: far above any real cycle, far below overflow. */
export const RENEWAL_MAX_HOURS = 1000;

export function isCertificationLevel(value: unknown): value is CertificationLevel {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CEC_REQUIREMENTS, value);
}

function parseIsoDate(iso: unknown): Date | null {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return null;
  const year = date.getUTCFullYear();
  return year < RENEWAL_MIN_YEAR || year > RENEWAL_MAX_YEAR ? null : date;
}

/** Last day of the month is kept when the target month is shorter (31 Aug + 6 months = 28 Feb). */
function addMonthsUtc(date: Date, months: number): Date {
  const out = new Date(date);
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, lastDay));
  return out;
}

type CheckedInput = { level: CertificationLevel; start: Date; today: Date; logged: number };

/**
 * The one place every renewal input is validated. Each of the checks returns a reason, never
 * throws, and takes `unknown`, so a caller outside TypeScript cannot get past it.
 */
function checkRenewalInput(
  input: unknown
): { problem: RenewalProblem } | { checked: CheckedInput } {
  if (input === null || typeof input !== 'object') return { problem: 'level' };
  const raw = input as Record<string, unknown>;
  if (!isCertificationLevel(raw.level)) return { problem: 'level' };
  const today = parseIsoDate(raw.today);
  if (!today) return { problem: 'today' };
  const start = parseIsoDate(raw.cycleStart);
  if (!start) return { problem: 'cycle-start' };
  if (start.getTime() > today.getTime()) return { problem: 'cycle-start-future' };
  const logged = raw.logged;
  if (logged === null || logged === undefined || logged === '') return { problem: 'hours-missing' };
  if (
    typeof logged !== 'number' ||
    !Number.isFinite(logged) ||
    logged < 0 ||
    logged > RENEWAL_MAX_HOURS
  ) {
    return { problem: 'hours' };
  }
  return { checked: { level: raw.level, start, today, logged } };
}

/** The reason an input is refused, or null when `planRenewal` will plan it. */
export function renewalProblem(input: unknown): RenewalProblem | null {
  const result = checkRenewalInput(input);
  return 'problem' in result ? result.problem : null;
}

/**
 * Plans the rest of one CEC cycle. Pure and timezone-free (UTC dates), so the browser
 * calculator and the tests give the same answer. Returns null for input it cannot trust.
 */
export function planRenewal(input: {
  level: CertificationLevel;
  cycleStart: string;
  logged: number | null;
  today: string;
}): RenewalPlan | null {
  const result = checkRenewalInput(input);
  if ('problem' in result) return null;
  const { level, start, today } = result.checked;
  const rule = CEC_REQUIREMENTS[level];

  const due = new Date(start);
  due.setUTCFullYear(due.getUTCFullYear() + rule.years);
  // 29 February rolls to 1 March in a non-leap year; keep the end of February instead.
  if (start.getUTCMonth() === 1 && due.getUTCMonth() === 2) due.setUTCDate(0);

  const dayMs = 24 * 60 * 60 * 1000;
  const daysLeft = Math.round((due.getTime() - today.getTime()) / dayMs);
  // Round hours DOWN (the small addend absorbs binary noise such as 1.1 * 10): 13.95 hours
  // must never read as the full 14.
  const logged = Math.floor(result.checked.logged * 10 + 1e-9) / 10;
  const remaining = Math.max(0, Math.round((rule.cecs - logged) * 10) / 10);
  const monthsLeft = daysLeft / (365.25 / 12);

  let status: RenewalPlan['status'];
  if (remaining === 0) status = 'met';
  else if (daysLeft < 0) status = 'overdue';
  else if (due.getTime() <= addMonthsUtc(today, 6).getTime()) status = 'due-soon';
  else status = 'on-track';

  const perMonth =
    remaining === 0 ? 0 : monthsLeft < 1 ? null : Math.ceil((remaining / monthsLeft) * 10) / 10;

  return {
    level,
    required: rule.cecs,
    logged,
    remaining,
    dueDate: due.toISOString().slice(0, 10),
    daysLeft,
    perMonth,
    status,
  };
}

/** Steps a registrant takes to renew, each stated by the IICRC itself (see RENEWAL_STEP_SOURCES). */
export const RENEWAL_STEPS = [
  'Pay your IICRC renewal fee each year.',
  'Complete CEC hours through approved courses or events before your cycle ends.',
  `Email each Certificate of Completion to ${IICRC_RENEWALS_EMAIL} yourself. The IICRC places that responsibility on the technician, so CARSI does not send it for you.`,
  'A Certified Firm can renew only when its Certified Technicians are current, so tell your employer once your CEC requirement is met.',
] as const;

/** Where each step is stated. Steps 1 to 3 are in the Australian FAQ; the firm step is in the general FAQ. */
export const RENEWAL_STEP_SOURCES = {
  technician: IICRC_SOURCES.australiaFaq,
  firmRenewal: IICRC_SOURCES.generalFaq,
} as const;

/** Standards rows for the page: ANSI editions plus Australian adoptions. */
export type HubStandardRow = {
  name: string;
  title: string;
  detail: string;
  href: string;
};

const STANDARD_ORDER = ['S500', 'S520', 'S700', 'S100', 'S300', 'S220', 'S400', 'S410', 'S540'];

export function hubStandardRows(): HubStandardRow[] {
  const au: HubStandardRow[] = AU_ADOPTIONS.map((a) => ({
    name: a.designation,
    title: a.title,
    detail: `Australian adoption, published by Standards Australia on ${formatAuDate(a.published)}.`,
    href: a.source,
  }));
  const ansi: HubStandardRow[] = STANDARD_ORDER.map((code) => IICRC_STANDARDS[code])
    .filter((s): s is IicrcStandard => Boolean(s))
    .map((s) => ({
      name: `ANSI/IICRC ${s.code}`,
      title: s.title,
      detail: `${s.edition} edition, ${s.year}.`,
      href: IICRC_SOURCES.standards,
    }));
  return [...au, ...ansi];
}

export function formatAuDate(iso: string): string {
  const date = parseIsoDate(iso);
  if (!date) return iso;
  return date.toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** Questions answered on the page and in its FAQPage JSON-LD (one array feeds both). */
export const REGISTRANT_HUB_FAQS: { question: string; answer: string }[] = [
  {
    question: 'How many CECs do I need to renew my IICRC certification?',
    answer: `The IICRC says Certified Technicians need 14 CECs every four years, and Master and Inspector certifications need 14 CECs every two years. Each CEC hour is one hour of approved education. These figures were read on iicrc.org on ${CHECKED_ON}; confirm them with the IICRC before you renew.`,
  },
  {
    question: 'Who sends my CEC evidence to the IICRC?',
    answer: `You do. The IICRC's Australian FAQ says it is the technician's responsibility to submit CEC evidence, by emailing each Certificate of Completion to ${IICRC_RENEWALS_EMAIL}. The planner on this page helps you work out what is due; it does not submit anything for you.`,
  },
  {
    question: 'Does a CARSI course make me IICRC certified?',
    answer: `No. IICRC certification is earned through a school approved by the IICRC and its examination. ${CARSI_PROVIDER_STATUS} A CARSI course that the IICRC has approved for CECs counts toward keeping a certification you already hold, and each such course shows its CEC hours.`,
  },
  {
    question: 'How do I check a restoration company is one of the IICRC’s Certified Firms?',
    answer:
      "Search the company on the IICRC Global Locator, the IICRC's own register of Certified Firms and technicians. The IICRC also publishes a list of companies found using its logo without being Certified Firms. To check a CARSI credential, open the verification link printed on it.",
  },
  {
    question: 'Which IICRC standards apply in Australia and New Zealand?',
    answer:
      'IICRC standards are published by the IICRC as American National Standards. Australia has also adopted the water damage standard as AS-IICRC S500:2025, published by Standards Australia in March 2025. This page lists current editions and links to where to buy them; it does not reproduce their content.',
  },
  {
    question: 'Is this page run by the IICRC?',
    answer: `No. The Registrant Hub is run by CARSI, an independent Australian training provider and an ${IICRC_APPROVED_CEC_PROVIDER}. It is not part of, or endorsed by, the IICRC. Every IICRC rule here links to the IICRC page it came from.`,
  },
];

/** Shown on every Hub surface. */
export const INDEPENDENCE_NOTE = `CARSI is independent. This Hub is not part of, or endorsed by, the IICRC. IICRC rules shown here were read on iicrc.org on ${CHECKED_ON}; always confirm with the IICRC before you renew.`;
