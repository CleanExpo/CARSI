'use client';

import { useId, useState } from 'react';

import { formSurfaceStyles, type FormSurface } from '@/components/ui/form-surface';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CoursePurchaseOptions } from '@/components/lms/CoursePurchaseOptions';
import { buildCourseCheckoutUrls } from '@/lib/checkout-urls';
import {
  MIN_TEAM_SEATS,
  type CoursePurchaseMode,
  validateTeamSeatCount,
} from '@/lib/checkout-purchase-mode';
import { trackFunnelEvent } from '@/lib/analytics/track-funnel-event';
import { TurnstileWidget } from '@/components/security/TurnstileWidget';
import { isSafeInternalPath } from '@/lib/auth/guest-recovery-path';
import {
  purchaseSurveyCheckoutFieldFor,
  rememberPurchaseSurveyKey,
} from '@/lib/marketing/purchase-survey-key';
import { analyticsConsentCheckoutField } from '@/lib/analytics/consent-client';

/** Fail-closed client check: empty or space-only email never reaches checkout or free enrol. */
export function guestEnrolEmailIsUsable(value: string): boolean {
  const email = value.trim();
  return email.includes('@') && email.length >= 3 && !email.includes(' ');
}

/**
 * Where to send a guest who already owns the course (409 from checkout).
 * Prefer set-password for unclaimed provisional accounts, then sign-in,
 * then the learn path. Never follow an off-site URL.
 */
export function guestCheckoutRefusalDestination(data: {
  already_enrolled?: boolean;
  needs_password_setup?: boolean;
  reset_path?: string;
  login_path?: string;
  learn_path?: string;
}): string | null {
  if (!data.already_enrolled) return null;
  if (data.needs_password_setup && data.reset_path && isSafeInternalPath(data.reset_path)) {
    return data.reset_path;
  }
  if (data.login_path && isSafeInternalPath(data.login_path)) return data.login_path;
  if (data.learn_path && isSafeInternalPath(data.learn_path)) return data.learn_path;
  return '/forgot-password';
}

type Props = {
  slug: string;
  priceAud: number;
  isFree: boolean;
  showTeamOption?: boolean;
  surface?: FormSurface;
};

export function GuestEnrolForm({
  slug,
  priceAud,
  isFree,
  showTeamOption = false,
  surface = 'light',
}: Props) {
  const styles = formSurfaceStyles[surface];
  const fieldId = useId();
  const nameId = `${fieldId}-name`;
  const nameHelpId = `${fieldId}-name-help`;
  const emailId = `${fieldId}-email`;
  const passwordId = `${fieldId}-password`;
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [purchaseMode, setPurchaseMode] = useState<CoursePurchaseMode>('self');
  const [teamSeats, setTeamSeats] = useState(MIN_TEAM_SEATS);
  const [turnstileToken, setTurnstileToken] = useState('');
  // The free path creates the account here, so it needs a password. The paid path only starts
  // a Stripe Checkout; the account (and its password) is set up on the confirmation page after
  // payment, so the form must not ask for one or promise one (WS1 fix 4, GP-543).
  const freePath = isFree || priceAud <= 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!guestEnrolEmailIsUsable(email)) {
      setError('Enter a valid email address.');
      return;
    }
    setLoading(true);
    setError(null);

    trackFunnelEvent({
      name: 'enrol_click',
      course_slug: slug,
      purchase_mode: purchaseMode,
      is_free: freePath,
    });

    try {
      if (freePath) {
        const res = await fetch('/api/lms/enrollments/guest-free', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, email, password, full_name: fullName, turnstileToken }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          learn_url?: string;
          detail?: string;
          requires_sign_in?: boolean;
        };
        if (!res.ok) {
          setError(data.detail ?? 'Could not complete enrolment');
          return;
        }
        // Existing account: the server enrols nothing and grants no session — the
        // user is sent to sign in (learn_url points to /login) to finish enrolling.
        window.location.href =
          data.learn_url ?? (data.requires_sign_in ? '/login' : '/dashboard/student');
        return;
      }

      if (purchaseMode === 'team') {
        const seatErr = validateTeamSeatCount(teamSeats);
        if (seatErr) {
          setError(seatErr);
          return;
        }
      }

      const { success_url, cancel_url } = buildCourseCheckoutUrls(
        window.location.origin,
        slug,
        undefined,
        purchaseMode === 'team' ? { teamSeats } : undefined,
      );
      // GP-783: a repeat of this purchase sends the same key, so it reuses the first Stripe session.
      const surveyField = purchaseSurveyCheckoutFieldFor(
        `${slug}:${purchaseMode}:${purchaseMode === 'team' ? teamSeats : 1}`
      );
      const res = await fetch('/api/lms/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug,
          success_url,
          cancel_url,
          customer_email: email,
          guest_checkout: true,
          full_name: fullName,
          purchase_mode: purchaseMode,
          ...(purchaseMode === 'team' ? { team_seat_count: teamSeats } : {}),
          ...surveyField,
          ...analyticsConsentCheckoutField(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        checkout_url?: string;
        detail?: string;
        already_enrolled?: boolean;
        needs_password_setup?: boolean;
        reset_path?: string;
        login_path?: string;
        learn_path?: string;
      };
      const refusal = guestCheckoutRefusalDestination(data);
      if (refusal) {
        window.location.href = refusal;
        return;
      }
      if (!res.ok) {
        setError(data.detail ?? 'Checkout could not start');
        return;
      }
      if (data.checkout_url) {
        // Only a checkout that reached Stripe keeps its survey key (GP-694).
        rememberPurchaseSurveyKey(surveyField.survey_key);
        trackFunnelEvent({
          name: 'checkout_started',
          course_slug: slug,
          purchase_mode: purchaseMode,
          value_aud: purchaseMode === 'team' ? priceAud * teamSeats : priceAud,
        });
        sessionStorage.setItem(
          'carsi_guest_checkout',
          JSON.stringify({ email, fullName, slug }),
        );
        window.location.href = data.checkout_url;
        return;
      }
      setError('Unexpected checkout response');
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    // data-quick-enrol-card: the daily live buy-path guard finds this card by it (GP-674).
    <form
      onSubmit={handleSubmit}
      data-quick-enrol-card=""
      className={`space-y-3 rounded-lg border p-4 ${styles.card}`}
    >
      <p className={`text-xs ${styles.help}`}>
        {freePath
          ? 'Quick enrol — create your account and start learning in one step.'
          : 'Quick enrol — pay securely now. After payment you set up your account on the confirmation page, or sign in there if you already have one.'}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor={nameId} className={styles.label}>
          Full name
        </Label>
        {/* A free course asking for a real name reads as data collection unless you say why.
            It is on the credential, so it cannot be dropped — state the reason instead of
            leaving the buyer to assume the worst. */}
        <p id={nameHelpId} className={`text-xs ${styles.help}`}>
          Printed on your credential — enter it as you want it to appear. You can change it later in
          your account.
        </p>
        <Input
          id={nameId}
          name="guest-full-name"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          aria-describedby={nameHelpId}
          className={styles.input}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={emailId} className={styles.label}>
          Email
        </Label>
        <Input
          id={emailId}
          name="guest-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className={styles.input}
        />
      </div>
      {freePath ? (
        <div className="space-y-1.5">
          <Label htmlFor={passwordId} className={styles.label}>
            Password (min 8 characters)
          </Label>
          <Input
            id={passwordId}
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className={styles.input}
          />
        </div>
      ) : null}
      {showTeamOption && !freePath ? (
        <CoursePurchaseOptions
          mode={purchaseMode}
          onModeChange={setPurchaseMode}
          teamSeats={teamSeats}
          onTeamSeatsChange={setTeamSeats}
          unitPriceAud={priceAud}
          disabled={loading}
          surface={surface}
        />
      ) : null}
      <TurnstileWidget onVerify={setTurnstileToken} surface={surface} />
      {error ? <p className={`text-sm ${styles.error}`}>{error}</p> : null}
      <Button
        type="submit"
        disabled={loading}
        className="w-full rounded-sm border border-[#ed9d24]/70 bg-[#ed9d24] font-semibold text-[#111111]"
        size="lg"
      >
        {loading
          ? 'Processing…'
          : freePath
            ? 'Enrol free & start'
            : purchaseMode === 'team'
              ? `Continue to pay — $${(priceAud * teamSeats).toFixed(0)} AUD (${teamSeats} seats)`
              : `Continue to pay — $${priceAud.toFixed(0)} AUD`}
      </Button>
      <p className={`text-center text-xs ${styles.help}`}>
        Already have an account?{' '}
        <a
          href={`/login?next=${encodeURIComponent(`/courses/${slug}`)}`}
          className={`underline underline-offset-2 hover:no-underline ${styles.link}`}
        >
          Sign in
        </a>
      </p>
    </form>
  );
}
