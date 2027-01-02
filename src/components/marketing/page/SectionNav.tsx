import Link from 'next/link';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';

/** Tab row under a page hero that links its sibling pages. Scrolls sideways on a phone. */
export function SectionNav({
  items,
  current,
  label,
}: {
  items: readonly { href: string; label: string }[];
  current: string;
  label: string;
}) {
  return (
    <nav aria-label={label} className="border-b border-slate-200 bg-white">
      <ul
        className={`${PUBLIC_SHELL_INNER_CLASS} flex [scrollbar-width:none] gap-7 overflow-x-auto md:gap-9`}
      >
        {items.map((item) => {
          const active = item.href === current;
          return (
            <li key={item.href} className="shrink-0">
              <Link
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-14 items-center border-b-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none focus-visible:ring-inset ${
                  active
                    ? 'border-[#146fc2] text-[#146fc2]'
                    : 'border-transparent text-slate-600 hover:text-[#146fc2]'
                }`}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
