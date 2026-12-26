'use client';

import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { apiClient } from '@/lib/api/client';
import {
  pathwayNavGranted,
  resolveContextualNavSnapshot,
  shouldShowPathwaysNavLink,
  shouldShowTeamNavLink,
  teamNavGranted,
  type ContextualNavLoadState,
} from '@/lib/learner-contextual-nav';

export type LearnerContextualNavEntitlements = {
  loadState: ContextualNavLoadState;
  pathwaysAccess: ReturnType<typeof resolveContextualNavSnapshot>['pathwaysAccess'];
  teamAccess: ReturnType<typeof resolveContextualNavSnapshot>['teamAccess'];
  showOnboarding: boolean;
  showPathwaysLink: boolean;
  showTeamLink: boolean;
  showMemberHqLink: boolean;
  refetch: () => void;
};

const LearnerContextualNavContext = createContext<LearnerContextualNavEntitlements | null>(null);

/** Single entitlement fetch shared by sidebar and mobile drawer (PX-P1-03). */
export function LearnerContextualNavProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const onTeamRoute = pathname.startsWith('/dashboard/team');
  const onPathwaysRoute = pathname.startsWith('/dashboard/pathways');
  const showOnboarding = pathname.startsWith('/dashboard/onboarding');

  const [loadState, setLoadState] = useState<ContextualNavLoadState>('loading');
  const [pathwaysEnrolled, setPathwaysEnrolled] = useState(false);
  const [hasTeam, setHasTeam] = useState(false);
  const [hasActiveMembership, setHasActiveMembership] = useState(false);
  const [fetchGen, setFetchGen] = useState(0);

  const refetch = useCallback(() => {
    setFetchGen((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoadState('loading');
      try {
        const [teamRes, pathwayRes, subRes] = await Promise.all([
          apiClient.get<{ team: unknown | null }>('/api/lms/teams/me'),
          apiClient.get<{
            pathways?: Array<{ courses?: Array<{ enrolled?: boolean }> }>;
          }>('/api/lms/pathways/me/progress'),
          apiClient.get<{ has_subscription?: boolean }>('/api/lms/subscription/status'),
        ]);
        if (cancelled) return;
        setPathwaysEnrolled(pathwayNavGranted(pathwayRes));
        setHasTeam(teamNavGranted(teamRes?.team));
        setHasActiveMembership(Boolean(subRes?.has_subscription));
        setLoadState('ready');
      } catch {
        if (!cancelled) {
          setLoadState('error');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pathname, fetchGen]);

  const value = useMemo((): LearnerContextualNavEntitlements => {
    const snapshot = resolveContextualNavSnapshot({
      loadState,
      pathwaysEnrolled,
      hasTeam,
    });
    return {
      loadState: snapshot.loadState,
      pathwaysAccess: snapshot.pathwaysAccess,
      teamAccess: snapshot.teamAccess,
      showOnboarding,
      showPathwaysLink: shouldShowPathwaysNavLink(
        snapshot.pathwaysAccess,
        onPathwaysRoute,
        snapshot.loadState
      ),
      showTeamLink: shouldShowTeamNavLink(snapshot.teamAccess, onTeamRoute, snapshot.loadState),
      showMemberHqLink: hasActiveMembership,
      refetch,
    };
  }, [
    hasActiveMembership,
    hasTeam,
    loadState,
    onPathwaysRoute,
    onTeamRoute,
    pathwaysEnrolled,
    refetch,
    showOnboarding,
  ]);

  return (
    <LearnerContextualNavContext.Provider value={value}>
      {children}
    </LearnerContextualNavContext.Provider>
  );
}

export function useLearnerContextualNavEntitlements(): LearnerContextualNavEntitlements {
  const ctx = useContext(LearnerContextualNavContext);
  if (!ctx) {
    throw new Error('useLearnerContextualNavEntitlements requires LearnerContextualNavProvider');
  }
  return ctx;
}
