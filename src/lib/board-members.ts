import { IICRC_APPROVED_CEC_PROVIDER } from '@/lib/iicrc/approved-wording';
/**
 * CARSI board / leadership roster (single source of truth for the "Meet the Board" section).
 *
 * Only verifiable people and role titles belong here — do not invent biographical detail.
 * Seeded with the confirmed names from package.json (author + contributor). Add further board
 * members, photos (drop assets in public/board/ and set `photoUrl`), and fuller bios as the
 * founder supplies them.
 */

export interface BoardMember {
  /** Display order (ascending). */
  order: number;
  name: string;
  /** Exact role title. */
  role: string;
  /** Short factual bio. Keep to sourced/known facts; leave brief until confirmed. */
  bio: string;
  /** Path under /public (e.g. "/board/name.jpg"). Without one, the hero shows no portrait. */
  photoUrl?: string;
  /** Optional professional link (LinkedIn, profile page). */
  profileUrl?: string;
}

export const BOARD_MEMBERS: BoardMember[] = [
  {
    order: 1,
    name: 'Philip McGurk',
    role: 'Founder',
    bio: `Founder of CARSI, leading the institute’s direction across course development, CARSI's standing as an ${IICRC_APPROVED_CEC_PROVIDER} and industry partnerships.`,
    photoUrl: '/board/phill-mcgurk.webp',
  },
  {
    order: 2,
    name: 'Rana Muzamil',
    role: 'Technical Lead & Manager',
    bio: 'Technical Lead and Manager, responsible for the CARSI platform and the delivery of the online training system.',
    photoUrl: '/board/rana-muzamil.webp',
  },
];

/** Board members in display order. */
export function getBoardMembers(): BoardMember[] {
  return [...BOARD_MEMBERS].sort((a, b) => a.order - b.order);
}
