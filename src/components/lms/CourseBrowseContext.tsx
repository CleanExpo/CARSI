'use client';

import { apiClient } from '@/lib/api/client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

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
  membershipIncludesCatalogue: membershipIncludesCatalogueProp = false,
  children,
}: {
  courseLinkBase: string;
  enrolledSlugs?: readonly string[];
  membershipIncludesCatalogue?: boolean;
  children: ReactNode;
}) {
  const base = courseLinkBase.replace(/\/$/, '') || '/courses';
  const [membershipIncludesCatalogue, setMembershipIncludesCatalogue] = useState(
    membershipIncludesCatalogueProp
  );

  useEffect(() => {
    setMembershipIncludesCatalogue(membershipIncludesCatalogueProp);
  }, [membershipIncludesCatalogueProp]);

  useEffect(() => {
    let cancelled = false;
    void apiClient
      .get<{ has_subscription?: boolean }>('/api/lms/subscription/status')
      .then((res) => {
        if (!cancelled && res?.has_subscription) {
          setMembershipIncludesCatalogue(true);
        }
      })
      .catch(() => {
        // keep server-provided value
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
