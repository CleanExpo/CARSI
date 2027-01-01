'use client';

import { createContext, useContext, type ReactNode } from 'react';

const CourseBrowseContext = createContext<{
  courseLinkBase: string;
  enrolledSlugs: ReadonlySet<string>;
  /** When true, paid catalogue courses show as included for an active yearly member. */
  membershipIncludesCatalogue: boolean;
}>({
  courseLinkBase: '/courses',
  enrolledSlugs: new Set(),
  membershipIncludesCatalogue: false,
});

export function CourseBrowseProvider({
  courseLinkBase,
  enrolledSlugs,
  membershipIncludesCatalogue = false,
  children,
}: {
  courseLinkBase: string;
  enrolledSlugs?: readonly string[];
  membershipIncludesCatalogue?: boolean;
  children: ReactNode;
}) {
  const base = courseLinkBase.replace(/\/$/, '') || '/courses';
  return (
    <CourseBrowseContext.Provider
      value={{
        courseLinkBase: base,
        enrolledSlugs: new Set(enrolledSlugs ?? []),
        membershipIncludesCatalogue,
      }}
    >
      {children}
    </CourseBrowseContext.Provider>
  );
}

export function useCourseBrowseBase() {
  return useContext(CourseBrowseContext);
}
