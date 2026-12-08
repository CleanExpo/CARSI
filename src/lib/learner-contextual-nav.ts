/**
 * Learner sidebar — optional "Learning path" and Team links are entitlement-gated.
 * Pure helpers keep UX states testable without fetching.
 */

export type ContextualNavLoadState = 'loading' | 'ready' | 'error';

export type PathwaysNavAccess = 'granted' | 'none' | 'unknown';
export type TeamNavAccess = 'granted' | 'none' | 'unknown';

export type PathwayProgressShape = {
  pathways?: Array<{ courses?: Array<{ enrolled?: boolean }> }>;
};

export function pathwayNavGranted(progress: PathwayProgressShape | null | undefined): boolean {
  return (progress?.pathways ?? []).some((p) => (p.courses ?? []).some((c) => c.enrolled === true));
}

export function teamNavGranted(team: unknown | null | undefined): boolean {
  return team != null && typeof team === 'object';
}

export type ContextualNavSnapshot = {
  loadState: ContextualNavLoadState;
  pathwaysAccess: PathwaysNavAccess;
  teamAccess: TeamNavAccess;
};

export function resolveContextualNavSnapshot(params: {
  loadState: ContextualNavLoadState;
  pathwaysEnrolled: boolean;
  hasTeam: boolean;
}): ContextualNavSnapshot {
  if (params.loadState === 'loading') {
    return { loadState: 'loading', pathwaysAccess: 'unknown', teamAccess: 'unknown' };
  }
  if (params.loadState === 'error') {
    return { loadState: 'error', pathwaysAccess: 'unknown', teamAccess: 'unknown' };
  }
  return {
    loadState: 'ready',
    pathwaysAccess: params.pathwaysEnrolled ? 'granted' : 'none',
    teamAccess: params.hasTeam ? 'granted' : 'none',
  };
}

/** Show dashboard pathway nav when enrolled in a pathway course or already on the route (deep link). */
export function shouldShowPathwaysNavLink(
  access: PathwaysNavAccess,
  onPathwaysRoute: boolean,
  loadState: ContextualNavLoadState
): boolean {
  if (access === 'granted') return true;
  if (onPathwaysRoute && loadState !== 'loading') return true;
  return false;
}

/** Show team nav when the member has a team or is on a team route after a non-loading fetch. */
export function shouldShowTeamNavLink(
  access: TeamNavAccess,
  onTeamRoute: boolean,
  loadState: ContextualNavLoadState
): boolean {
  if (access === 'granted') return true;
  if (onTeamRoute && loadState !== 'loading') return true;
  return false;
}

export const LEARNER_PATHWAYS_EXPLORE_HREF = '/pathways';
export const LEARNER_TEAM_HELP_HREF = '/dashboard/help';
