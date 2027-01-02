'use client';

import { ArrowRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';

import { BUTTON_OUTLINE } from '@/components/marketing/buttons';
import { disciplineTabToParam } from '@/lib/catalogue/discipline-param';
import {
  FREE_RESOURCES,
  FREE_RESOURCE_JURISDICTIONS,
  RESOURCE_STATUS_LABEL,
  isBuildingCodeResource,
  groupResourcesByCategory,
  type FreeResource,
  type ResourceJurisdiction,
} from '@/lib/resources/free-resources';
import {
  RESOURCE_CATEGORIES,
  resourceCategoryLabel,
  type ResourceCategoryId,
} from '@/lib/resources/categories';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "2026-10-14" to "14 October 2026" without touching the time zone. */
export function formatReadDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** Id of the /resources page heading; the hub menu link moves keyboard focus here. */
export const RESOURCES_HEADING_ID = 'resources-heading';

const CATEGORY_IDS = new Set<string>(RESOURCE_CATEGORIES.map((c) => c.id));

function categoryFromHash(hash: string): ResourceCategoryId | null {
  let id: string;
  try {
    id = decodeURIComponent(hash.replace(/^#/, ''));
  } catch {
    return null;
  }
  return CATEGORY_IDS.has(id) ? (id as ResourceCategoryId) : null;
}

/**
 * Shown once above every group that holds an NCC or ABCB card, in place of per-card
 * applicability claims.
 */
export const BUILDING_CODE_NOTE =
  'Building code rules differ by state and territory, and editions are amended. Before relying on any document here, confirm with your building surveyor or state building regulator which edition and amendments apply to your project.';

const SELECT_CLASS =
  'min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 focus-visible:ring-2 focus-visible:ring-[#2490ed]/40 focus-visible:outline-none';

/** Course tab that teaches the same subject, where there is one. */
const RELATED_COURSES: Partial<Record<ResourceCategoryId, { label: string; tab: string }>> = {
  'moisture-and-condensation': { label: 'Water damage and drying courses', tab: 'Water Damage' },
  'ventilation-and-indoor-air': { label: 'Mould and air quality courses', tab: 'Mould' },
  'flood-and-storm-resilience': { label: 'Water damage and drying courses', tab: 'Water Damage' },
  'healthy-homes-nz': { label: 'Mould remediation courses', tab: 'Mould' },
};

/** Guides shown per topic before "Show all". A topic with one more than this shows them all. */
export const TOPIC_PREVIEW = 4;

function ResourceRow({ item, hidden }: { item: FreeResource; hidden?: boolean }) {
  return (
    <li
      hidden={hidden}
      className="group relative grid gap-3 border-b border-slate-300 py-6 md:grid-cols-[minmax(0,1fr)_auto] md:gap-8 [&[hidden]]:hidden"
    >
      <div>
        <h3 className="text-lg leading-snug font-semibold text-slate-950">
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors group-hover:text-[#146fc2] after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[#146fc2]"
          >
            {item.title}
            <span className="sr-only"> (opens the publisher&rsquo;s site in a new tab)</span>
          </a>
        </h3>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-700">{item.note}</p>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.publisher}</p>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">
          {item.attribution}. Checked {formatReadDate(item.readDate)}.
        </p>
      </div>
      <div className="flex flex-wrap items-start gap-2 text-xs font-semibold md:w-44 md:justify-end">
        {item.status ? (
          <span className="rounded-full bg-amber-100 px-3 py-1.5 text-amber-950">
            {RESOURCE_STATUS_LABEL[item.status]}
          </span>
        ) : null}
        <span className="rounded-full bg-[#071426] px-3 py-1.5 text-white">{item.format}</span>
        <span className="rounded-full bg-slate-200 px-3 py-1.5 text-slate-800">
          {item.jurisdiction}
        </span>
        <span className="rounded-full bg-slate-200 px-3 py-1.5 text-slate-800">{item.licence}</span>
      </div>
    </li>
  );
}

export function ResourcesBrowser() {
  const [category, setCategory] = useState<'all' | ResourceCategoryId>('all');
  const [jurisdiction, setJurisdiction] = useState<'all' | ResourceJurisdiction>('all');

  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<ReadonlySet<ResourceCategoryId>>(new Set());
  // Someone who searched or filtered has already narrowed the list, so show every match.
  const narrowed = category !== 'all' || jurisdiction !== 'all' || query.trim() !== '';

  const toggleTopic = (id: ResourceCategoryId, open: boolean) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (open) next.add(id);
      else next.delete(id);
      return next;
    });
    // The button moves when the list changes length, so take the reader to where they left off.
    requestAnimationFrame(() => {
      const section = document.getElementById(id);
      if (open) section?.querySelectorAll<HTMLElement>('li a')[TOPIC_PREVIEW]?.focus();
      else document.getElementById(`${id}-heading`)?.focus();
    });
  };

  const visible = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return FREE_RESOURCES.filter(
      (item) =>
        (category === 'all' || item.category === category) &&
        (jurisdiction === 'all' || item.jurisdiction === jurisdiction) &&
        words.every((word) =>
          `${item.title} ${item.publisher} ${item.note}`.toLowerCase().includes(word)
        )
    );
  }, [category, jurisdiction, query]);

  const scrollTarget = useRef<ResourceCategoryId | null>(null);
  const shownCategories = useRef<ReadonlySet<ResourceCategoryId>>(new Set());

  // The header's category links point at /resources#<category>. A filter can remove that
  // section, so following the link would change the hash and land nowhere. When a category
  // anchor is followed, relax only the filters that hide it, then scroll to it. Next's Link
  // navigates with pushState (no hashchange), hence the capture-phase click listener as well.
  //
  // Those links sit in a disclosure that closes (and so hides the focused link) on click, which
  // drops keyboard focus to <body>. A same-route link therefore moves focus to the heading it
  // points at: the page heading for the hub link, the category heading otherwise. This runs in
  // the capture phase, before the menu's own click handler hides the link.
  useEffect(() => {
    const focusHeading = (id: string) => document.getElementById(id)?.focus();
    const reveal = (id: ResourceCategoryId) => {
      if (shownCategories.current.has(id)) {
        focusHeading(`${id}-heading`);
        return;
      }
      setQuery('');
      setCategory((c) => (c === 'all' || c === id ? c : 'all'));
      setJurisdiction((j) =>
        j === 'all' || FREE_RESOURCES.some((i) => i.category === id && i.jurisdiction === j)
          ? j
          : 'all'
      );
      scrollTarget.current = id;
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname) {
        return;
      }
      // The hub link ("All free resources") is this same route with no hash. Next's Link does
      // not remount the page, so clear the filters here or the list stays filtered.
      if (!url.hash) {
        setQuery('');
        setCategory('all');
        setJurisdiction('all');
        focusHeading(RESOURCES_HEADING_ID);
        return;
      }
      const id = categoryFromHash(url.hash);
      if (id) reveal(id);
    };
    const onHashChange = () => {
      const id = categoryFromHash(window.location.hash);
      if (id) reveal(id);
    };
    document.addEventListener('click', onClick, true);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, []);

  const groups = useMemo(
    () =>
      groupResourcesByCategory(
        visible,
        RESOURCE_CATEGORIES.map((c) => c.id)
      ),
    [visible]
  );

  // Runs after the relaxed filters have re-rendered the section. When nothing was hidden the
  // groups do not change and the browser's own anchor scroll already applies.
  useEffect(() => {
    shownCategories.current = new Set(groups.map((g) => g.category));
    const id = scrollTarget.current;
    if (!id) return;
    scrollTarget.current = null;
    document.getElementById(id)?.scrollIntoView?.({ block: 'start' });
    document.getElementById(`${id}-heading`)?.focus({ preventScroll: true });
  }, [groups]);

  return (
    <div className="grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-20">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <label htmlFor="resource-search" className="mb-2 block text-sm font-semibold">
          Search the guides
        </label>
        <div className="relative">
          <Search
            className="absolute top-1/2 left-4 h-4 w-4 -translate-y-1/2 text-slate-500"
            aria-hidden
          />
          <input
            id="resource-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Mould, flood, timber"
            className="min-h-12 w-full rounded-full border border-slate-300 bg-white pr-4 pl-11 text-base text-slate-900 placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none"
          />
        </div>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <div>
            <label htmlFor="resource-category" className="mb-2 block text-sm font-semibold">
              Topic
            </label>
            <select
              id="resource-category"
              className={SELECT_CLASS}
              value={category}
              onChange={(e) => setCategory(e.target.value as 'all' | ResourceCategoryId)}
            >
              <option value="all">All topics</option>
              {RESOURCE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="resource-jurisdiction" className="mb-2 block text-sm font-semibold">
              State or country
            </label>
            <select
              id="resource-jurisdiction"
              className={SELECT_CLASS}
              value={jurisdiction}
              onChange={(e) => setJurisdiction(e.target.value as 'all' | ResourceJurisdiction)}
            >
              <option value="all">Everywhere</option>
              {FREE_RESOURCE_JURISDICTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="mt-5 text-sm text-slate-600" role="status">
          {narrowed
            ? `Showing ${visible.length} of ${FREE_RESOURCES.length} resources`
            : `${FREE_RESOURCES.length} resources in ${groups.length} topics`}
        </p>
        <nav aria-label="Jump to a topic" className="mt-6 hidden lg:block">
          {groups.map((group) => (
            <a
              key={group.category}
              href={`#${group.category}`}
              className="flex min-h-10 items-center justify-between gap-3 border-t border-slate-200 py-2 text-[15px] font-medium text-slate-700 transition hover:text-[#146fc2] focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none"
            >
              {resourceCategoryLabel(group.category)}
              <span className="text-sm text-slate-500 tabular-nums">{group.items.length}</span>
            </a>
          ))}
        </nav>
      </div>

      <div>
        {groups.length === 0 ? (
          <p className="text-lg text-slate-700">
            No resources match those filters. Try a different word, topic or state.
          </p>
        ) : (
          groups.map((group) => {
            const related = RELATED_COURSES[group.category];
            const long = !narrowed && group.items.length > TOPIC_PREVIEW + 1;
            const open = expanded.has(group.category);
            return (
              <section
                key={group.category}
                id={group.category}
                aria-labelledby={`${group.category}-heading`}
                className="mb-20 scroll-mt-24 last:mb-0"
              >
                <h2
                  id={`${group.category}-heading`}
                  tabIndex={-1}
                  className="font-[family-name:var(--font-display)] text-3xl leading-tight font-semibold tracking-[-0.02em] text-slate-950 focus:outline-none md:text-[2.75rem]"
                >
                  {resourceCategoryLabel(group.category)}
                </h2>
                {related ? (
                  <Link
                    href={`/courses?discipline=${disciplineTabToParam(related.tab)}#catalogue`}
                    className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-[#146fc2] underline-offset-4 hover:underline"
                  >
                    {related.label}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                ) : null}
                {group.items.some(isBuildingCodeResource) ? (
                  <p
                    data-testid="building-code-note"
                    className="mt-3 max-w-3xl text-sm leading-relaxed text-amber-950"
                  >
                    {BUILDING_CODE_NOTE}
                  </p>
                ) : null}
                <ul id={`${group.category}-list`} className="mt-6 border-t border-slate-300">
                  {group.items.map((item, i) => (
                    <ResourceRow
                      key={item.id}
                      item={item}
                      hidden={long && !open && i >= TOPIC_PREVIEW}
                    />
                  ))}
                </ul>
                {long ? (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={`${group.category}-list`}
                    onClick={() => toggleTopic(group.category, !open)}
                    className={`mt-8 ${BUTTON_OUTLINE}`}
                  >
                    {open ? 'Show fewer' : `Show all ${group.items.length} guides`}
                    <span className="sr-only"> in {resourceCategoryLabel(group.category)}</span>
                  </button>
                ) : null}
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
