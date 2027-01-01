'use client';

import { useAuth } from '@/components/auth/auth-provider';
import { CoursePurchaseOptions } from '@/components/lms/CoursePurchaseOptions';
import { guestCheckoutRefusalDestination, GuestEnrolForm } from '@/components/lms/GuestEnrolForm';
import {
  PrerequisiteLockNotice,
  type PrerequisiteLink,
} from '@/components/lms/PrerequisiteLockNotice';
import { Button } from '@/components/ui/button';
import { analyticsConsentCheckoutField } from '@/lib/analytics/consent-client';
import { trackFunnelEvent } from '@/lib/analytics/track-funnel-event';
import { authApi } from '@/lib/api/auth';
import { apiClient, ApiClientError } from '@/lib/api/client';
import {
  MIN_TEAM_SEATS,
  validateTeamSeatCount,
  type CoursePurchaseMode,
} from '@/lib/checkout-purchase-mode';
import { buildCourseCheckoutUrls } from '@/lib/checkout-urls';
import { confirmFreeEnrolment } from '@/lib/lms/confirm-free-enrolment';
import {
  enrolButtonPrimaryLabel,
  fetchSubscriptionStatusWithRetries,
  learnPathForSlug,
  membershipEnrolUserMessage,
  membershipStatusAnnouncement,
  shouldOfferGuestCheckoutAlternate,
  shouldShowPurchaseOptions,
  type CourseAccessState,
  type SubscriptionMembershipState,
} from '@/lib/lms/enrol-button-membership';
import {
  purchaseSurveyCheckoutFieldFor,
  rememberPurchaseSurveyKey,
} from '@/lib/marketing/purchase-survey-key';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * Full-page sign-in redirect for a logged-out Enrol click. Always on the current origin, with the
 * page to come back to in `next` (GP-745).
 */
export function loginRedirectHref(returnTo: string, origin: string): string {
  return new URL(`/login?next=${encodeURIComponent(returnTo)}`, origin).href;
}

interface EnrolButtonProps {
  slug: string;
  priceAud?: number;
  isFree?: boolean;
  /** Server-known yearly membership cover (dashboard course detail). */
  catalogueIncluded?: boolean;
  /** Prerequisite courses (DECISIONS #41). Non-empty → the course may be locked for this learner. */
  prerequisites?: PrerequisiteLink[];
}

type PrereqState = 'none' | 'checking' | 'locked' | 'unlocked' | 'check_failed';

interface PrereqStatusResponse {
  locked: boolean;
  enrolled?: boolean;
  prerequisites?: { slug: string; title: string }[];
}

const NO_PREREQUISITES: PrerequisiteLink[] = [];

type PricingApi = {
  payableAud: number;
  listPriceAud: number;
  hasDiscount?: boolean;
  isFree?: boolean;
  included_in_membership?: boolean;
};

interface SubStatusResponse {
  has_subscription: boolean;
  status: string | null;
  status_check_failed?: boolean;
}

interface CheckoutResponse {
  enrolled?: boolean;
  checkout_url?: string;
}

interface ConfirmResponse {
  learn_url?: string;
  team_purchase?: boolean;
}

interface CurriculumResponse {
  resume_lesson_id?: string | null;
}

export function EnrolButton({
  slug,
  priceAud = 0,
  isFree = false,
  catalogueIncluded = false,
  prerequisites = NO_PREREQUISITES,
}: EnrolButtonProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorNextStep, setErrorNextStep] = useState<string | null>(null);
  const [membershipState, setMembershipState] = useState<SubscriptionMembershipState>('idle');
  const [courseAccess, setCourseAccess] = useState<CourseAccessState>('idle');
  const [learnUrl, setLearnUrl] = useState<string | null>(null);
  const [membershipRecheckNonce, setMembershipRecheckNonce] = useState(0);
  const [pricing, setPricing] = useState<PricingApi | null>(null);
  const [mode, setMode] = useState<'guest' | 'member'>('guest');
  const [purchaseMode, setPurchaseMode] = useState<CoursePurchaseMode>('self');
  const [teamSeats, setTeamSeats] = useState(MIN_TEAM_SEATS);
  const hasPrerequisites = prerequisites.length > 0;
  const [prereqState, setPrereqState] = useState<PrereqState>(
    hasPrerequisites ? 'checking' : 'none'
  );
  const [lockedBy, setLockedBy] = useState<PrerequisiteLink[]>(prerequisites);
  const [enrolledWhileLocked, setEnrolledWhileLocked] = useState(false);
  const [prereqRecheckNonce, setPrereqRecheckNonce] = useState(0);
  const submittingRef = useRef(false);

  const subscribed = membershipState === 'subscribed';
  const enrolled = courseAccess === 'enrolled';

  useEffect(() => {
    if (!hasPrerequisites) return;
    if (!user?.id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- mirrors the subscription-status effect above
      setPrereqState('locked');
      return;
    }
    let cancelled = false;
    setPrereqState('checking');
    apiClient
      .get<PrereqStatusResponse>(`/api/lms/courses/${encodeURIComponent(slug)}/prerequisites`)
      .then((data) => {
        if (cancelled) return;
        if (data.locked && data.prerequisites && data.prerequisites.length > 0) {
          setLockedBy(data.prerequisites);
        }
        setEnrolledWhileLocked(data.enrolled === true);
        setPrereqState(data.locked ? 'locked' : 'unlocked');
      })
      .catch(() => {
        if (!cancelled) setPrereqState('check_failed');
      });
    return () => {
      cancelled = true;
    };
  }, [hasPrerequisites, user?.id, slug, prereqRecheckNonce]);

  useEffect(() => {
    if (!user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- pre-existing RA-4192 rule promotion; behaviour-preserving suppression, real fix tracked separately
      setMembershipState('idle');
      setCourseAccess('idle');
      setLearnUrl(null);
      setMode('guest');
      return;
    }
    setMode('member');
    let cancelled = false;
    setMembershipState('checking');
    setCourseAccess('checking');
    setLearnUrl(null);

    void (async () => {
      const subResult = await fetchSubscriptionStatusWithRetries(() =>
        apiClient.get<SubStatusResponse>('/api/lms/subscription/status')
      );
      if (cancelled) return;
      if (!subResult.ok) {
        setMembershipState('check_failed');
      } else {
        setMembershipState(subResult.hasSubscription ? 'subscribed' : 'none');
      }

      try {
        const curriculum = await apiClient.get<CurriculumResponse>(
          `/api/lms/courses/${encodeURIComponent(slug)}/curriculum`
        );
        if (cancelled) return;
        setCourseAccess('enrolled');
        setLearnUrl(learnPathForSlug(slug, curriculum.resume_lesson_id));
      } catch {
        if (cancelled) return;
        // Checkout refuses a second purchase of an owned course, so an unclear answer is safe here.
        setCourseAccess('not_enrolled');
        setLearnUrl(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, slug, membershipRecheckNonce]);

  useEffect(() => {
    if (!user?.id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- pre-existing RA-4192 rule promotion; behaviour-preserving suppression, real fix tracked separately
      setPricing(null);
      return;
    }
    let cancelled = false;
    apiClient
      .get<PricingApi>(`/api/lms/courses/${encodeURIComponent(slug)}/pricing`)
      .then((data) => {
        if (!cancelled) setPricing(data);
      })
      .catch(() => {
        if (!cancelled) setPricing(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id, slug]);

  const includedInMembership = Boolean(
    catalogueIncluded || pricing?.included_in_membership || membershipState === 'subscribed'
  );
  // What a place in this course costs. A member's own place is free, but seats for their team are not.
  const unitPrice = pricing?.payableAud ?? priceAud;
  const effectiveFree = includedInMembership
    ? false
    : pricing != null
      ? Boolean(pricing.isFree)
      : isFree;
  const showDiscountHint = Boolean(
    !includedInMembership && pricing?.hasDiscount && !pricing.isFree
  );
  const seatsAreSold = !effectiveFree && unitPrice > 0;
  const isPaid = !includedInMembership && seatsAreSold;

  const showPurchaseOptions = shouldShowPurchaseOptions({
    membership: membershipState,
    courseAccess,
    isPaid,
  });

  const primaryLabel = enrolButtonPrimaryLabel({
    submitting: loading,
    membership: membershipState,
    courseAccess,
    subscribed,
    enrolled,
    isPaid,
    purchaseMode,
    teamSeats,
    effectivePrice: unitPrice,
    listPriceAud: pricing?.listPriceAud,
    showDiscountHint,
    effectiveFree,
  });

  const statusAnnouncement = membershipStatusAnnouncement({
    membership: membershipState,
    courseAccess,
    enrolled,
  });

  const membershipChecking =
    membershipState === 'checking' || courseAccess === 'checking' || membershipState === 'idle';

  function retryMembershipCheck() {
    setError(null);
    setErrorNextStep(null);
    setMembershipRecheckNonce((n) => n + 1);
  }

  async function handleMemberEnrol(modeOverride?: CoursePurchaseMode) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setLoading(true);
    setError(null);
    setErrorNextStep(null);

    try {
      const buyMode: CoursePurchaseMode = modeOverride ?? purchaseMode;

      if (enrolled && learnUrl && buyMode !== 'team') {
        window.location.href = learnUrl;
        return;
      }

      trackFunnelEvent({
        name: 'enrol_click',
        course_slug: slug,
        purchase_mode: buyMode,
        is_free: effectiveFree,
      });

      const returnTo = pathname && pathname.startsWith('/') ? pathname : `/courses/${slug}`;

      const currentUser = user ?? (await authApi.getCurrentUser());
      if (!currentUser) {
        window.location.href = loginRedirectHref(returnTo, window.location.origin);
        return;
      }

      if (buyMode === 'team') {
        const seatErr = validateTeamSeatCount(teamSeats);
        if (seatErr) {
          setError(seatErr);
          return;
        }
      }

      if (subscribed && buyMode !== 'team') {
        try {
          const enrolledResponse = await apiClient.post<ConfirmResponse>(
            '/api/lms/subscription/enroll',
            { slug }
          );
          window.location.href = enrolledResponse.learn_url ?? learnUrl ?? '/dashboard/student';
        } catch (err) {
          if (err instanceof ApiClientError) {
            const guided = membershipEnrolUserMessage(err);
            setError(guided.message);
            setErrorNextStep(guided.nextStep);
          } else {
            setError('Could not enrol with your membership.');
          }
        }
        return;
      }

      const { success_url, cancel_url } = buildCourseCheckoutUrls(
        window.location.origin,
        slug,
        undefined,
        buyMode === 'team' ? { teamSeats } : undefined
      );
      const surveyField = purchaseSurveyCheckoutFieldFor(
        `${slug}:${buyMode}:${buyMode === 'team' ? teamSeats : 1}`
      );
      const data = await apiClient.post<CheckoutResponse>('/api/lms/checkout', {
        slug,
        success_url,
        cancel_url,
        purchase_mode: buyMode,
        ...(buyMode === 'team' ? { team_seat_count: teamSeats } : {}),
        ...(currentUser.email ? { customer_email: currentUser.email } : {}),
        ...surveyField,
        ...analyticsConsentCheckoutField(),
      });

      if (data.enrolled) {
        try {
          window.location.href = await confirmFreeEnrolment(slug);
        } catch (err) {
          const msg =
            err instanceof ApiClientError ? err.message : 'Could not complete free enrolment.';
          setError(msg);
        }
        return;
      }

      if (data.checkout_url) {
        rememberPurchaseSurveyKey(surveyField.survey_key);
        trackFunnelEvent({
          name: 'checkout_started',
          course_slug: slug,
          purchase_mode: buyMode,
          value_aud: buyMode === 'team' ? unitPrice * teamSeats : unitPrice,
        });
        window.location.href = data.checkout_url;
        return;
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.payload?.code === 'prerequisite_not_met') {
        const fromServer = Array.isArray(err.payload?.prerequisites)
          ? (err.payload.prerequisites as PrerequisiteLink[])
          : [];
        if (fromServer.length > 0) setLockedBy(fromServer);
        setPrereqState('locked');
        setError(err.message || null);
        return;
      }
      if (err instanceof ApiClientError && err.status === 409) {
        if (err.payload?.included_in_membership === true && subscribed) {
          try {
            const enrolledResponse = await apiClient.post<ConfirmResponse>(
              '/api/lms/subscription/enroll',
              { slug }
            );
            window.location.href = enrolledResponse.learn_url ?? learnUrl ?? '/dashboard/student';
            return;
          } catch (enrollErr) {
            if (enrollErr instanceof ApiClientError) {
              const guided = membershipEnrolUserMessage(enrollErr);
              setError(guided.message);
              setErrorNextStep(guided.nextStep);
            }
            return;
          }
        }
        const refusal = guestCheckoutRefusalDestination({
          already_enrolled:
            err.payload?.already_enrolled === true || Boolean(err.payload?.learn_path),
          needs_password_setup: err.payload?.needs_password_setup === true,
          reset_path:
            typeof err.payload?.reset_path === 'string' ? err.payload.reset_path : undefined,
          login_path:
            typeof err.payload?.login_path === 'string' ? err.payload.login_path : undefined,
          learn_path:
            typeof err.payload?.learn_path === 'string' ? err.payload.learn_path : undefined,
        });
        if (refusal) {
          window.location.href = refusal;
          return;
        }
        setError(err.message || 'You already own this course.');
      } else if (err instanceof ApiClientError && err.status === 404) {
        setError('Checkout service is not configured yet. Please contact support.');
      } else {
        setError('Something went wrong. Please try again.');
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  /** Seats for other people, sold on their own: the buyer's own place is locked or already covered. */
  function teamSeatPurchase(note?: string) {
    return (
      <>
        <CoursePurchaseOptions
          mode="team"
          onModeChange={() => {}}
          teamSeats={teamSeats}
          onTeamSeatsChange={setTeamSeats}
          unitPriceAud={unitPrice}
          disabled={loading}
          teamOnly
          teamOnlyNote={note}
        />
        <Button
          onClick={() => void handleMemberEnrol('team')}
          disabled={loading}
          variant="outline"
          className="w-full"
        >
          {loading
            ? 'Processing…'
            : `Buy ${teamSeats} team seats — $${(unitPrice * teamSeats).toFixed(0)} AUD`}
        </Button>
      </>
    );
  }

  if (prereqState === 'check_failed') {
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-800">
          We couldn&apos;t verify course prerequisites
        </p>
        <p className="text-sm text-slate-600">
          Purchase and enrol options stay hidden until we can confirm whether this course is
          unlocked for you.
        </p>
        <Button
          type="button"
          variant="outline"
          className="min-h-12 w-full"
          onClick={() => setPrereqRecheckNonce((n) => n + 1)}
        >
          Try again
        </Button>
      </div>
    );
  }

  if (prereqState === 'locked') {
    const returnTo = pathname && pathname.startsWith('/') ? pathname : `/courses/${slug}`;
    return (
      <div className="space-y-2">
        <PrerequisiteLockNotice
          prerequisites={lockedBy.length > 0 ? lockedBy : prerequisites}
          signInHref={user ? undefined : `/login?next=${encodeURIComponent(returnTo)}`}
        />
        {error && lockedBy.length === 0 ? <p className="text-sm text-red-500">{error}</p> : null}
        {/* Anyone may buy TEAM seats for a prerequisite course (founder decision 02/11/2026);
            every seat, the buyer's included, stays locked until its holder completes it. */}
        {user && seatsAreSold && !enrolledWhileLocked ? (
          <div className="space-y-2 pt-2">
            {teamSeatPurchase()}
            {error && lockedBy.length > 0 ? <p className="text-sm text-red-500">{error}</p> : null}
          </div>
        ) : null}
      </div>
    );
  }

  if (!user || mode === 'guest') {
    return (
      <div className="space-y-3">
        {user ? (
          <button
            type="button"
            onClick={() => setMode('member')}
            className="text-xs text-[#2490ed] hover:underline"
          >
            Use my signed-in account instead
          </button>
        ) : null}
        <GuestEnrolForm
          slug={slug}
          priceAud={unitPrice}
          isFree={effectiveFree}
          showTeamOption={isPaid}
        />
      </div>
    );
  }

  return (
    <div className="min-h-[8.5rem]">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>
      {shouldOfferGuestCheckoutAlternate({ membership: membershipState }) ? (
        <button
          type="button"
          onClick={() => setMode('guest')}
          className="mb-2 text-xs text-[#4b5563] hover:text-[#146fc2]"
        >
          Quick enrol with a different email
        </button>
      ) : null}
      {membershipState === 'check_failed' ? (
        <div className="space-y-3">
          <p className="text-sm font-medium text-slate-800">
            We couldn&apos;t check your membership
          </p>
          <p className="text-sm text-slate-600">
            To avoid charging you for a course that may be included, purchase is hidden until we can
            verify your membership.
          </p>
          <Button
            type="button"
            variant="outline"
            className="min-h-12 w-full"
            disabled={membershipChecking || loading}
            onClick={retryMembershipCheck}
          >
            {membershipChecking ? 'Checking membership…' : 'Try again'}
          </Button>
        </div>
      ) : (
        <>
          {showPurchaseOptions ? (
            <div className="mb-3">
              <CoursePurchaseOptions
                mode={purchaseMode}
                onModeChange={setPurchaseMode}
                teamSeats={teamSeats}
                onTeamSeatsChange={setTeamSeats}
                unitPriceAud={unitPrice}
                disabled={loading || membershipChecking}
              />
            </div>
          ) : null}
          <Button
            onClick={() => void handleMemberEnrol()}
            disabled={loading || membershipChecking || prereqState === 'checking'}
            className="min-h-12 w-full rounded-sm border border-[#ed9d24]/70 bg-[#ed9d24] font-semibold text-[#111111] shadow-[0_10px_24px_rgba(237,157,36,0.32)] transition-all hover:bg-[#f2ad4e] hover:shadow-[0_14px_28px_rgba(237,157,36,0.4)]"
            size="lg"
          >
            {primaryLabel}
          </Button>
          {seatsAreSold && !membershipChecking && (subscribed || enrolled) ? (
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium text-[#146fc2]">
                Buying for your team?
              </summary>
              <div className="mt-3 space-y-2">
                {teamSeatPurchase(
                  'Your own place is already covered. These seats are for other people.'
                )}
              </div>
            </details>
          ) : null}
        </>
      )}
      {error ? (
        <div className="mt-2 min-h-[2.5rem] space-y-1">
          <p className="text-sm text-red-500">{error}</p>
          {errorNextStep ? <p className="text-sm text-slate-600">{errorNextStep}</p> : null}
        </div>
      ) : (
        <div className="mt-2 min-h-[2.5rem]" aria-hidden />
      )}
    </div>
  );
}
