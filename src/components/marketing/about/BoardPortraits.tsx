import Image from 'next/image';

import type { BoardMember } from '@/lib/board-members';

/** The About hero portraits: one tall card per board member, staggered, drifting on scroll. */
export function BoardPortraits({ members }: { members: BoardMember[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5">
      {members.map((member, i) =>
        member.photoUrl ? (
          <li
            key={member.name}
            className={`about-portrait ${i % 2 ? 'about-portrait--low mt-12 sm:mt-24' : ''}`}
          >
            <figure className="relative aspect-[4/5.6] overflow-hidden rounded-[1.75rem] bg-[#c3d4e6] sm:rounded-[2.25rem]">
              <Image
                src={member.photoUrl}
                alt={`Portrait of ${member.name}`}
                fill
                priority
                sizes="(min-width: 1024px) 26vw, 46vw"
                className="object-cover object-bottom"
              />
              <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#071426] via-[#071426]/75 to-transparent px-4 pt-20 pb-4 sm:px-6 sm:pb-6">
                <span className="block font-[family-name:var(--font-display)] text-lg leading-tight font-semibold text-white sm:text-2xl">
                  {member.name}
                </span>
                <span className="mt-1 block text-xs text-[#b9d9f7] sm:text-sm">{member.role}</span>
              </figcaption>
            </figure>
          </li>
        ) : null
      )}
    </ul>
  );
}
