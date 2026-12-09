/**
 * IICRC standards — current editions (single source of truth).
 *
 * Licence-critical accuracy: public copy that cites an IICRC S-standard should
 * cite its current edition/year so CARSI's CEC content reads as current. Import
 * from here rather than hard-coding an edition inline, so a standard revision is
 * a one-line change that propagates everywhere.
 *
 * Editions verified first-source against iicrc.org (2026-07-09). Re-checked 2026-12-09:
 * S220 moved to its 2nd edition (IICRC press release, 20 August 2026), and S400 and S410
 * (both 1st edition, 2025) were added from the iicrc.org standards status page.
 *
 * The Australian adoption of S500 is now confirmed first-source: Standards Australia lists
 * "AS-IICRC S500:2025", published 28/03/2025, as Current (store.standards.org.au, checked
 * 2026-12-09). It is held in AU_ADOPTIONS below, separate from the ANSI editions, because it is
 * a different publisher's document.
 */

export interface IicrcStandard {
  /** Standard code, e.g. "S500". */
  code: string;
  /** Full title. */
  title: string;
  /** Ordinal edition, e.g. "5th". */
  edition: string;
  /** Publication year of the current edition. */
  year: number;
}

/** Current editions, keyed by code. Update a single entry when a standard is revised. */
export const IICRC_STANDARDS: Record<string, IicrcStandard> = {
  S100: {
    code: 'S100',
    title: 'Professional Cleaning of Textile Floor Coverings',
    edition: '7th',
    year: 2021,
  },
  S220: {
    code: 'S220',
    title: 'Professional Inspection of Hard Surface Floor Coverings',
    edition: '2nd',
    year: 2026,
  },
  S300: { code: 'S300', title: 'Professional Upholstery Cleaning', edition: '2nd', year: 2025 },
  S400: {
    code: 'S400',
    title:
      'Professional Cleaning, Maintenance, and Restoration of the Commercial Built Environment',
    edition: '1st',
    year: 2025,
  },
  S410: {
    code: 'S410',
    title: 'Professional Cleaning of the Built Environment for Infection Prevention and Control',
    edition: '1st',
    year: 2025,
  },
  S500: {
    code: 'S500',
    title: 'Professional Water Damage Restoration',
    edition: '5th',
    year: 2021,
  },
  S520: { code: 'S520', title: 'Professional Mold Remediation', edition: '4th', year: 2024 },
  S540: { code: 'S540', title: 'Trauma and Crime Scene Cleanup', edition: '2nd', year: 2023 },
  S700: {
    code: 'S700',
    title: 'Professional Fire and Smoke Damage Restoration',
    edition: '1st',
    year: 2025,
  },
};

/**
 * Format a standard reference with its current edition/year, e.g.
 * `formatStandard('S520')` → "ANSI/IICRC S520 (4th ed., 2024)".
 * Returns the bare code if the standard is not in the registry.
 */
export function formatStandard(code: string): string {
  const s = IICRC_STANDARDS[code.toUpperCase()];
  if (!s) return code;
  return `ANSI/IICRC ${s.code} (${s.edition} ed., ${s.year})`;
}

/** An Australian adoption of an IICRC standard, published by Standards Australia. */
export interface AuAdoption {
  /** The designation exactly as Standards Australia prints it. */
  designation: string;
  title: string;
  /** The IICRC code it adopts. */
  adopts: string;
  /** ISO date Standards Australia published it. */
  published: string;
  /** Standards Australia store page, the source for every field here. */
  source: string;
  /** ISO date the source was last read. */
  checked: string;
}

export const AU_ADOPTIONS: AuAdoption[] = [
  {
    designation: 'AS-IICRC S500:2025',
    title: 'Standard for Professional Water Damage Restoration',
    adopts: 'S500',
    published: '2025-03-28',
    source: 'https://store.standards.org.au/product/as-iicrc-s500-2025',
    checked: '2026-12-09',
  },
];
