import { X } from 'lucide-react';
import Link from 'next/link';

import { YEARLY_MEMBERSHIP_MEMBER_HQ } from '@/lib/membership-marketing';

/** First visit after checkout. Only rendered once the membership itself is confirmed active. */
export function MemberWelcomeBanner() {
  return (
    <div className="learner-home-surface learner-home-card relative mb-8 overflow-hidden rounded-[1.25rem] px-7 py-6">
      <Link
        href={YEARLY_MEMBERSHIP_MEMBER_HQ}
        replace
        scroll={false}
        className="absolute top-3 right-3 inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-400 transition hover:bg-white/10 hover:text-white"
        aria-label="Dismiss welcome message"
      >
        <X className="h-4 w-4" aria-hidden />
      </Link>
      <p className="bg-gradient-to-r from-sky-200 via-cyan-200 to-indigo-200 bg-clip-text text-[11px] font-semibold tracking-[0.2em] text-transparent uppercase">
        Welcome to membership
      </p>
      <h2 className="mt-3 max-w-2xl pr-8 text-[1.35rem] font-semibold tracking-tight text-white">
        Your yearly membership is active
      </h2>
      <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-300/90">
        Enrol in each course you want to take. Your membership covers it, with no extra course
        charges. Come back here to keep learning, see your progress and manage your membership.
      </p>
    </div>
  );
}
