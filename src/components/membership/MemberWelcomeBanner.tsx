'use client';

import { X } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useState } from 'react';

export function MemberWelcomeBanner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const showInitially = searchParams.get('welcome') === '1';
  const [visible, setVisible] = useState(showInitially);

  const dismiss = useCallback(() => {
    setVisible(false);
    const next = new URLSearchParams(searchParams.toString());
    next.delete('welcome');
    const q = next.toString();
    router.replace(q ? `/dashboard/membership?${q}` : '/dashboard/membership', { scroll: false });
  }, [router, searchParams]);

  if (!visible) return null;

  return (
    <div
      className="learner-home-surface learner-home-card relative mb-8 overflow-hidden rounded-[1.25rem] px-7 py-6"
      role="status"
    >
      <button
        type="button"
        onClick={dismiss}
        className="absolute top-4 right-4 rounded-full p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
        aria-label="Dismiss welcome message"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
      <p className="bg-gradient-to-r from-sky-200 via-cyan-200 to-indigo-200 bg-clip-text text-[11px] font-semibold tracking-[0.2em] text-transparent uppercase">
        Welcome to membership
      </p>
      <h2 className="mt-3 max-w-2xl text-[1.35rem] font-semibold tracking-tight text-white">
        Your yearly membership is active
      </h2>
      <p className="mt-2 max-w-2xl text-[15px] leading-6 text-slate-300/90">
        Enrol in each course you want to take — membership covers access with no extra course
        charges. Use this dashboard to continue learning, track progress and manage your membership.
      </p>
    </div>
  );
}