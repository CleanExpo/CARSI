import type { ReactNode } from 'react';
import Link from 'next/link';

import { BUTTON_BLUE, BUTTON_OUTLINE } from '@/components/marketing/buttons';
import { PANEL_TITLE, PANEL_WHITE } from '@/components/marketing/page/PageSection';

const pillBase =
  'inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:ring-offset-2 focus-visible:outline-none';
const pillActive = `${pillBase} bg-[#146fc2] text-white`;
const pillIdle = `${pillBase} bg-white text-slate-700 ring-1 ring-slate-200 hover:text-[#146fc2] hover:ring-[#146fc2]`;

export function HubFilterPills({
  items,
  activeValue,
  allLabel = 'All',
  buildHref,
  label,
}: {
  items: readonly { value: string; label: string }[];
  activeValue?: string;
  allLabel?: string;
  buildHref: (value?: string) => string;
  /** Names the row for screen readers. */
  label: string;
}) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      <Link
        href={buildHref()}
        aria-current={!activeValue ? 'true' : undefined}
        className={!activeValue ? pillActive : pillIdle}
      >
        {allLabel}
      </Link>
      {items.map((item) => (
        <Link
          key={item.value}
          href={buildHref(item.value)}
          aria-current={activeValue === item.value ? 'true' : undefined}
          className={activeValue === item.value ? pillActive : pillIdle}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

export function HubCategoryPills({
  basePath,
  categories,
  activeCategory,
  queryParams,
  allLabel = 'All',
}: {
  basePath: string;
  categories: string[];
  activeCategory?: string;
  queryParams?: Record<string, string | undefined>;
  allLabel?: string;
}) {
  return (
    <HubFilterPills
      label="Filter by category"
      items={categories.map((cat) => ({ value: cat, label: cat }))}
      activeValue={activeCategory}
      allLabel={allLabel}
      buildHref={(category) => {
        const params = new URLSearchParams();
        if (category) params.set('category', category);
        for (const [key, value] of Object.entries(queryParams ?? {})) {
          if (value) params.set(key, value);
        }
        const qs = params.toString();
        return qs ? `${basePath}?${qs}` : basePath;
      }}
    />
  );
}

/** Shown when a list has nothing in it. Says so, and offers somewhere to go. */
export function HubEmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className={`${PANEL_WHITE} md:p-14`}>
      <h2 className={`max-w-xl md:text-4xl ${PANEL_TITLE}`}>{title}</h2>
      <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">{children}</p>
      {action ? (
        <Link href={action.href} className={`mt-7 ${BUTTON_BLUE}`}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

/** Invitation to contribute, at the foot or head of a list. */
export function HubSuggestBanner({
  title,
  description,
  href,
  ctaLabel,
}: {
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
}) {
  return (
    <div className="mt-14 flex flex-col items-start gap-6 border-t border-slate-300 pt-10 md:flex-row md:items-center md:justify-between">
      <div className="max-w-2xl">
        <h2 className={PANEL_TITLE}>{title}</h2>
        <p className="mt-2 text-base leading-relaxed text-slate-600">{description}</p>
      </div>
      <Link href={href} className={`shrink-0 ${BUTTON_OUTLINE}`}>
        {ctaLabel}
      </Link>
    </div>
  );
}

export function HubSectionLabel({ children }: { children: ReactNode }) {
  return <h2 className={`mb-6 md:text-3xl ${PANEL_TITLE}`}>{children}</h2>;
}
