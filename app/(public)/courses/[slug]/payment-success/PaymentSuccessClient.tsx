'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PurchaseSurvey } from '@/components/lms/PurchaseSurvey';
import { PaymentCheckNotice } from '@/components/payment-confirmation/PaymentCheckNotice';
import { apiClient, ApiClientError } from '@/lib/api/client';
import { buildGuestPasswordSetupPath, isSafeInternalPath } from '@/lib/auth/guest-recovery-path';
import {
  checkoutLookupPath,
  checkoutSessionMatches,
  lookupFailureState,
  PAYMENT_SUPPORT_EMAIL,
  type PaymentCheckState,
} from '@/lib/payment-confirmation';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';

type Phase = 'confirming' | 'guest_setup' | 'done' | 'error';
/** Why the page could not confirm (UNI-4231): drives the shared neutral wording. */
type NoticeState = Exclude<PaymentCheckState, 'confirmed'>;

/** A stalled paid-session lookup gives the buyer the "could not check" notice instead of a spinner. */
export const SESSION_LOOKUP_TIMEOUT_MS = 10_000;

type SessionLookup = { email?: string; course_slug?: string; guest_checkout?: boolean };

/**
 * One instance per checkout session: a new `session_id` in the URL remounts the page, so
 * nothing confirmed for an earlier session (phase, email) can show for the next (UNI-4231).
 */
export function PaymentSuccessClient(props: { surveyEnabled?: boolean } = {}) {
  const sessionKey = useSearchParams().get('session_id') ?? '';
  return <PaymentSuccessForSession key={sessionKey} {...props} />;
}

function PaymentSuccessForSession({ surveyEnabled = false }: { surveyEnabled?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = useParams();
  const slug = typeof params.slug === 'string' ? params.slug : '';

  const [phase, setPhase] = useState<Phase>('confirming');
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [notice, setNotice] = useState<NoticeState>('not_found');
  const [sessionEmail, setSessionEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [learnUrl, setLearnUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [paidTwice, setPaidTwice] = useState(false);

  const isTeamPurchase = searchParams.get('purchase') === 'team';
  const teamSeatsParam = searchParams.get('seats');
  const teamCourseParam = searchParams.get('course') ?? slug;
  const sessionId = searchParams.get('session_id');

  const teamNextPath =
    sessionId && teamSeatsParam
      ? `/dashboard/team?session_id=${encodeURIComponent(sessionId)}&from_purchase=1&course=${encodeURIComponent(teamCourseParam)}&seats=${encodeURIComponent(teamSeatsParam)}`
      : null;

  const nextRaw = searchParams.get('next') ?? teamNextPath ?? '/dashboard/student';
  const nextPath = isSafeInternalPath(nextRaw) ? nextRaw : '/dashboard/student';

  useEffect(() => {
    if (isTeamPurchase && teamNextPath) {
      router.replace(teamNextPath);
    }
  }, [isTeamPurchase, teamNextPath, router]);

  useEffect(() => {
    if (isTeamPurchase) return;

    let cancelled = false;

    (async () => {
      if (!sessionId && !slug) {
        setNotice('missing');
        setPhase('error');
        return;
      }

      try {
        const data = await apiClient.post<{ learn_url?: string; paid_twice?: boolean }>(
          '/api/lms/enrollments/confirm',
          { ...(sessionId ? { session_id: sessionId } : { slug }) }
        );
        if (!cancelled) {
          const dest = data.learn_url ?? nextPath;
          setLearnUrl(dest);
          setPaidTwice(data.paid_twice === true);
          setPhase('done');
          // Someone who paid twice must see the message first, so they open the class themselves.
          if (!data.paid_twice) router.push(dest);
        }
        return;
      } catch (err) {
        // A 401/403 means "not logged in" → fall through to guest checkout
        // completion below. Any other failure (5xx, timeout, network) is a real
        // error on a payment path and must NOT be silently treated as a guest:
        // surface it so the buyer knows their enrolment didn't confirm. It is an
        // unavailable check, never a confirmation and never "not paid" (UNI-4231).
        // A 403 is a signed-in learner the server refused (another account's session,
        // a prerequisite): it must not fall through to the guest screen.
        const status = err instanceof ApiClientError ? err.status : 0;
        if (status === 403) {
          if (!cancelled) {
            setNotice('not_found');
            setPhase('error');
          }
          return;
        }
        if (status !== 401) {
          if (!cancelled) {
            setNotice('unavailable');
            setPhase('error');
          }
          return;
        }
        // Not logged in — guest checkout completion
      }

      if (!sessionId) {
        if (!cancelled) {
          setNotice('missing');
          setPhase('error');
        }
        return;
      }

      let lookupFailure: NoticeState = 'not_found';
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), SESSION_LOOKUP_TIMEOUT_MS);
      try {
        const res = await fetch(
          checkoutLookupPath(sessionId, { courseSlug: slug }),
          { signal: abort.signal }
        );
        let info: SessionLookup = {};
        if (res.ok) {
          // A 200 that is not the route's JSON is a check that did not complete.
          const parsed = (await res.json().catch(() => null)) as SessionLookup | null;
          if (parsed) info = parsed;
          else lookupFailure = 'unavailable';
        } else {
          lookupFailure = lookupFailureState(res.status);
        }
        // The route returns an email only for a paid session of THIS course; the same
        // rule (checkoutSessionMatches) is applied to its answer as a second check.
        const forThisCourse = checkoutSessionMatches(
          { course_slug: info.course_slug ?? '' },
          { courseSlug: slug },
        );
        if (!cancelled && info.email && forThisCourse) {
          setSessionEmail(info.email);
          const stored = sessionStorage.getItem('carsi_guest_checkout');
          if (stored) {
            try {
              const parsed = JSON.parse(stored) as { fullName?: string };
              if (parsed.fullName) setFullName(parsed.fullName);
            } catch {
              /* ignore */
            }
          }
          setPhase('guest_setup');
          return;
        }
      } catch {
        // Network failure or timeout: the buyer may well have paid.
        lookupFailure = 'unavailable';
      } finally {
        clearTimeout(timer);
      }

      if (!cancelled) {
        setNotice(lookupFailure);
        setPhase('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router, nextPath, sessionId, slug, isTeamPurchase]);

  async function handleGuestComplete(e: React.FormEvent) {
    e.preventDefault();
    if (!sessionId) return;
    setSubmitting(true);
    setConfirmError(null);
    try {
      const res = await fetch('/api/lms/enrollments/guest-complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          session_id: sessionId,
          password,
          full_name: fullName,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        learn_url?: string;
        detail?: string;
      };
      if (!res.ok) {
        setConfirmError(data.detail ?? 'Could not finish setup');
        return;
      }
      sessionStorage.removeItem('carsi_guest_checkout');
      window.location.href = data.learn_url ?? nextPath;
    } catch {
      setConfirmError('Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (isTeamPurchase && teamNextPath) {
    return (
      <main className="flex min-h-[60vh] items-center justify-center px-4">
        <Card className="w-full max-w-md border-[0.5px] border-white/6 bg-[#050505]">
          <CardContent className="p-8 text-center">
            <p className="text-white/60">Taking you to your team dashboard…</p>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (phase === 'guest_setup') {
    return (
      <main className="flex min-h-[60vh] items-center justify-center px-4">
        <Card className="w-full max-w-md border-[0.5px] border-white/6 bg-[#050505]">
          <CardContent className="space-y-4 p-8">
            <h1 className="text-2xl font-bold text-white">Payment successful</h1>
            <p className="text-sm text-white/60">
              Create your password for <strong className="text-white/80">{sessionEmail}</strong> to
              access your course. If you leave this page, use{' '}
              <a
                href={buildGuestPasswordSetupPath({
                  email: sessionEmail,
                  next: nextPath,
                })}
                className="text-[#2490ed] underline underline-offset-2"
              >
                Set your password
              </a>{' '}
              with this same email — you will not need to pay again.
            </p>
            {surveyEnabled ? <PurchaseSurvey sessionId={sessionId} /> : null}
            <form onSubmit={handleGuestComplete} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="ps-full-name" className="text-white/80">
                  Full name
                </Label>
                <Input
                  id="ps-full-name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="border-white/15 bg-white/5 text-white"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ps-password" className="text-white/80">
                  Password
                </Label>
                <Input
                  id="ps-password"
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="border-white/15 bg-white/5 text-white"
                />
              </div>
              {confirmError ? <p className="text-sm text-amber-200/90">{confirmError}</p> : null}
              <Button type="submit" disabled={submitting} className="w-full bg-[#146fc2] text-white hover:bg-[#0f5fa8]">
                {submitting ? 'Setting up…' : 'Start lesson 1'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (phase === 'error') {
    // UNI-4231 (LB-D3): the server did not confirm, so no tick and no "Payment successful".
    return (
      <main className="flex min-h-[60vh] items-center justify-center px-4">
        <Card className="w-full max-w-md border-[0.5px] border-white/6 bg-[#050505]">
          <CardContent className="p-8 text-center">
            <PaymentCheckNotice
              state={notice}
              headingClassName="mb-2 text-2xl font-bold text-white"
              bodyClassName="mb-2 text-sm text-white/60"
              linkClassName="text-[#2490ed] underline underline-offset-2"
            />
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="flex min-h-[60vh] items-center justify-center px-4">
      <Card className="w-full max-w-md border-[0.5px] border-white/6 bg-[#050505]">
        <CardContent className="p-8 text-center">
          {phase === 'done' ? <div className="mb-4 text-4xl">&#10003;</div> : null}
          <h1 className="mb-2 text-2xl font-bold text-white">
            {/* The confirm call proves an enrolment, which may be a free course or another
                course the buyer paid for, so say exactly that (UNI-4231). */}
            {phase === 'confirming' ? 'Confirming enrolment…' : 'You are enrolled'}
          </h1>
          {paidTwice && learnUrl ? (
            <>
              <p className="mb-6 text-white/60">
                You already had this class in your Renewal Pack, so you have paid for it twice. We
                have flagged this payment. Please email{' '}
                <a
                  href={`mailto:${PAYMENT_SUPPORT_EMAIL}`}
                  className="text-[#2490ed] underline underline-offset-2"
                >
                  {PAYMENT_SUPPORT_EMAIL}
                </a>{' '}
                so we can sort it out.
              </p>
              <Button asChild className="w-full bg-[#146fc2] text-white hover:bg-[#0f5fa8]">
                <Link href={learnUrl}>Open the class</Link>
              </Button>
            </>
          ) : (
            <p className="mb-2 text-white/60">
              {phase === 'done' && learnUrl
                ? 'Taking you to your first lesson…'
                : 'Please wait a moment.'}
            </p>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
