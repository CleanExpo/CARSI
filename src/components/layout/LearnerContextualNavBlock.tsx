'use client';

import { Building2, Loader2, Route, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CampusSidebarNavLink } from '@/components/layout/CampusSidebarNavLink';
import { useLearnerContextualNavEntitlements } from '@/components/layout/LearnerContextualNavProvider';
import {
  CAMPUS_FOCUS_RING_CLASS,
  CAMPUS_SHELL_MUTED_CLASS,
  CAMPUS_SIDEBAR_DIVIDER_CLASS,
} from '@/lib/campus-shell';
import {
  LEARNER_PATHWAYS_EXPLORE_HREF,
  LEARNER_TEAM_HELP_HREF,
} from '@/lib/learner-contextual-nav';
import { cn } from '@/lib/utils';

function ExplainerCard({
  title,
  body,
  actionHref,
  actionLabel,
}: {
  title: string;
  body: string;
  actionHref: string;
  actionLabel: string;
}) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/90 px-3 py-2.5">
      <p className="text-xs font-semibold text-slate-800">{title}</p>
      <p className={`mt-1 text-[11px] leading-snug ${CAMPUS_SHELL_MUTED_CLASS}`}>{body}</p>
      <Link
        href={actionHref}
        className={cn(
          'mt-2 inline-flex min-h-9 items-center text-xs font-semibold text-[#146fc2] underline-offset-2 hover:underline',
          CAMPUS_FOCUS_RING_CLASS
        )}
      >
        {actionLabel}
      </Link>
    </div>
  );
}

export function LearnerContextualNavBlock({
  className,
  showDivider = true,
}: {
  className?: string;
  showDivider?: boolean;
}) {
  const pathname = usePathname();
  const ent = useLearnerContextualNavEntitlements();

  const showExplainers = ent.loadState === 'ready' && (!ent.showPathwaysLink || !ent.showTeamLink);

  const showSection =
    ent.loadState !== 'ready' ||
    showExplainers ||
    ent.showPathwaysLink ||
    ent.showTeamLink ||
    ent.showOnboarding;

  if (!showSection) return null;

  return (
    <div className={className}>
      {showDivider ? <div className={CAMPUS_SIDEBAR_DIVIDER_CLASS} /> : null}
      <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
        Learning tools
      </p>

      {ent.loadState === 'loading' ? (
        <div
          className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500"
          aria-live="polite"
          aria-busy="true"
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#2490ed]" aria-hidden />
          Checking team and pathway access…
        </div>
      ) : null}

      {ent.loadState === 'error' ? (
        <div className="mb-2 space-y-2 px-1">
          <p className="px-2 text-[11px] leading-snug text-slate-600">
            We couldn&apos;t verify optional tools right now. Your courses and catalogue are
            unaffected.
          </p>
          <button
            type="button"
            onClick={() => ent.refetch()}
            className={cn(
              'mx-2 inline-flex min-h-9 items-center rounded-md px-2 text-xs font-semibold text-[#146fc2] hover:bg-slate-50',
              CAMPUS_FOCUS_RING_CLASS
            )}
          >
            Try again
          </button>
          <Link
            href="/dashboard/student"
            className={cn(
              'mx-2 flex min-h-9 items-center text-xs font-medium text-slate-600 hover:text-slate-950',
              CAMPUS_FOCUS_RING_CLASS
            )}
          >
            Back to My Learning
          </Link>
        </div>
      ) : null}

      {ent.showPathwaysLink ? (
        <CampusSidebarNavLink
          item={{ href: '/dashboard/pathways', label: 'Learning path', icon: Route }}
          pathname={pathname}
        />
      ) : null}

      {ent.loadState === 'ready' && !ent.showPathwaysLink ? (
        <ExplainerCard
          title="Learning pathways"
          body="Pathways group courses into career journeys. When you enroll in a pathway course, your progress tracker appears here."
          actionHref={LEARNER_PATHWAYS_EXPLORE_HREF}
          actionLabel="Explore pathways"
        />
      ) : null}

      {ent.showOnboarding ? (
        <CampusSidebarNavLink
          item={{
            href: '/dashboard/onboarding',
            label: 'Organisation onboarding',
            icon: Building2,
          }}
          pathname={pathname}
        />
      ) : null}

      {ent.showTeamLink ? (
        <CampusSidebarNavLink
          item={{ href: '/dashboard/team', label: 'Team', icon: Users }}
          pathname={pathname}
        />
      ) : null}

      {ent.loadState === 'ready' && !ent.showTeamLink ? (
        <div className="mt-2">
          <ExplainerCard
            title="Team learning"
            body="Employer and team seats add shared course access. When you join or lead a team, the team dashboard appears here."
            actionHref={LEARNER_TEAM_HELP_HREF}
            actionLabel="Help centre"
          />
        </div>
      ) : null}
    </div>
  );
}
