import type { BoardMember } from '@/lib/board-members';

/** "Meet the Board": each member's name, role and bio, readable without opening anything. */
export function MeetTheBoard({ members }: { members: BoardMember[] }) {
  if (members.length === 0) return null;

  return (
    <ul className="divide-y divide-slate-200 border-y border-slate-200">
      {members.map((member) => (
        <li
          key={member.name}
          className="grid gap-4 py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-12 md:py-14"
        >
          <div>
            <h3 className="font-[family-name:var(--font-display)] text-3xl leading-tight font-semibold tracking-[-0.02em] text-slate-950 md:text-5xl">
              {member.name}
            </h3>
            <p className="mt-2 text-sm font-semibold text-[#146fc2]">{member.role}</p>
          </div>
          <div>
            <p className="text-base leading-relaxed text-slate-600 md:text-lg">{member.bio}</p>
            {member.profileUrl ? (
              <a
                href={member.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-block text-sm font-semibold text-[#146fc2] underline underline-offset-4"
              >
                View profile
              </a>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
