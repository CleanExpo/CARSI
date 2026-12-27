/**
 * The 14-credit renewal pack: 14 one-hour classes, each with its own IICRC CEC approval, bought
 * in one checkout (founder go-ahead 22/12/2026).
 *
 * A pack id is written into the Stripe session and read back at fulfilment, so an id's class list
 * must NEVER change once it has been sold. To change the classes or the price, add a new id and
 * point CURRENT_CEC_PACK_ID at it; keep the old entry so late payments and refunds still resolve.
 *
 * None of these classes depends on the approvals that expire on 18/01/2027. Hours and expiry
 * dates are not written here: they are read from data/seed/cec-approvals.json on every request.
 *
 * No server imports: the page, the client button and the server all read this file.
 */
export type CecPack = {
  id: string;
  name: string;
  /** Total for the pack, GST included. */
  priceCents: number;
  /** Credits the classes must add up to for the pack to be on sale. */
  credits: number;
  courseSlugs: readonly string[];
};

export const CURRENT_CEC_PACK_ID = 'cec-renewal-pack-14-v1';

const PACKS: readonly CecPack[] = [
  {
    id: CURRENT_CEC_PACK_ID,
    name: 'CARSI Renewal Pack',
    priceCents: 40600,
    credits: 14,
    courseSlugs: [
      'introduction-to-psychrometry-science-and-calculations',
      'introduction-to-digital-moisture-mapping',
      'introduction-to-advanced-structural-drying-concepts',
      'introduction-to-controlled-environment-drying-methods',
      'introduction-to-forensic-investigations-for-water-losses',
      'introduction-to-consulting-for-complex-water-losses',
      'introduction-to-project-management-for-water-losses',
      'introduction-to-smoke-and-soot-damage-restoration',
      'introduction-to-applied-microbial-remediation',
      'introduction-to-iaq-and-mould-understanding-airborne-spread-and-containment',
      'introduction-to-improving-indoor-air-quality-after-water-damage',
      'introduction-to-air-quality-fundamentals',
      'introduction-to-monitoring-air-quality-on-the-job-site',
      'introduction-to-creating-a-clean-air-environment-best-practices-for-final-cleara',
    ],
  },
];

export const CEC_PACK_PATH = '/cec-renewal-pack';
export const CEC_PACK_SUCCESS_PATH = '/cec-renewal-pack/success';
/** `metadata.source` on the Stripe session. */
export const CEC_PACK_CHECKOUT_SOURCE = 'carsi-cec-pack';

/** The pack is taken off sale once any class has fewer than this many days of approval left. */
export const CEC_PACK_MIN_APPROVAL_DAYS = 60;

/**
 * How far the classes' own prices may add up from the pack price before it comes off sale. Allows
 * for one class listed at $28.97; anything bigger means a price changed and the pack needs a look.
 */
export const CEC_PACK_PRICE_TOLERANCE_CENTS = 100;

export function findCecPack(id: string | null | undefined): CecPack | null {
  const key = id?.trim().toLowerCase();
  return PACKS.find((p) => p.id === key) ?? null;
}

export function currentCecPack(): CecPack {
  return findCecPack(CURRENT_CEC_PACK_ID)!;
}

/** The pack a Stripe session paid for, or null when the session is not for a pack we know. */
export function cecPackFromSession(
  metadata: Record<string, string> | null | undefined
): CecPack | null {
  if (metadata?.source !== CEC_PACK_CHECKOUT_SOURCE) return null;
  return findCecPack(metadata.course_slug);
}
