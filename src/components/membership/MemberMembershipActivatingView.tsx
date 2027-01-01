'use client';

import { ArrowRight, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { DashboardPageReady } from '@/components/dashboard/DashboardPageReady';
import { YEARLY_MEMBERSHIP_HREF, YEARLY_MEMBERSHIP_MEMBER_HQ } from '@/lib/membership-marketing';

const surface = 'learner-home-surface learner-home-card overflow-hidden rounded-[1.25rem]';
const kicker =
  'bg-gradient-to-r from-sky-200 via-cyan-200 to-indigo-200 bg-clip-text text-[11px] font-semibold tracking-[0.2em] text-transparent uppercase';
const heading = 'font-semibold tracking-[-0.02em] text-white';
const muted = 'text-slate-300/80';
const btn =
  'inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-white via-sky-50 to-white px-5 py-2.5 text-[13px] font-semibold text-slate-950 shadow-[0_10px_28px_-10px_rgba(56,189,248,0.8)] transition hover:from-sky-50 hover:to-white';

/**
 * Shown on the membership page while a membership checkout is open or its first payment is unfinished.
 * The buyer may have just paid (the webhook is seconds behind) or may have walked away from
 * Stripe, and we cannot tell which, so nothing here says that a payment was received.
 */
export function MemberMembershipActivatingView() {
  const router = useRouter();
  const [polling, setPolling] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 30;

    async function tick() {
      if (cancelled || attempts >= maxAttempts) {
        setPolling(false);
        return;
      }
      attempts += 1;
      try {
        const res = await fetch('/api/lms/subscription/status', { credentials: 'include' });
        const data = res.ok ? ((await res.json()) as { has_subscription?: boolean }) : null;
        if (data?.has_subscription) {
          router.replace(`${YEARLY_MEMBERSHIP_MEMBER_HQ}?welcome=1`);
          router.refresh();
          return;
        }
      } catch {
        // keep polling
      }
      window.setTimeout(tick, 2000);
    }

    void tick();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <main className="learner-home -mx-4 w-[calc(100%+2rem)] min-w-0 px-4 pb-16 text-slate-900 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:-mx-10 lg:w-[calc(100%+5rem)] lg:px-10">
      <DashboardPageReady />
      <section className={surface}>
        <div className="px-7 py-8">
          <p className={kicker}>Checkout in progress</p>
          <h1 className={`mt-3 text-[1.5rem] ${heading}`}>Checking your yearly membership</h1>
          <p className={`mt-3 max-w-xl text-[15px] leading-6 ${muted}`}>
            If you have just finished checkout, your access usually appears here within a few
            seconds. If you left before paying, you have not been charged and can start again from
            the membership page.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {polling ? (
              <span className={`inline-flex items-center gap-2 text-sm ${muted}`}>
                <Loader2 className="h-4 w-4 animate-spin text-sky-300" aria-hidden />
                Checking membership status…
              </span>
            ) : (
              <p className={`text-sm ${muted}`}>
                Paid but still not seeing it?{' '}
                <button
                  type="button"
                  onClick={() => router.refresh()}
                  className="font-semibold text-sky-200 underline"
                >
                  Refresh this page
                </button>{' '}
                or contact{' '}
                <a
                  href="mailto:support@carsi.com.au"
                  className="font-semibold text-sky-200 underline"
                >
                  support@carsi.com.au
                </a>
                .
              </p>
            )}
          </div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/dashboard/courses" className={btn}>
              Browse course catalogue
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link
              href={YEARLY_MEMBERSHIP_HREF}
              className="inline-flex items-center px-2 text-[13px] font-semibold text-sky-200 underline"
            >
              Back to membership
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
