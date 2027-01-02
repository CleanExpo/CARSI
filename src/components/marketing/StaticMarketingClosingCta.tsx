import { ArrowRight, Compass, Ticket } from 'lucide-react';
import Link from 'next/link';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { ccwRoadshowPath } from '@/lib/marketing/ccw-roadshow';

/**
 * Closing CTA without client-side motion — avoids empty bands when framer whileInView does not run.
 */
export function StaticMarketingClosingCta() {
  return (
    <section
      aria-labelledby="marketing-closing-cta-heading"
      className="relative overflow-hidden bg-[#146fc2] py-20 md:py-28"
    >
      <div className={`relative mx-auto max-w-2xl text-center ${PUBLIC_SHELL_INNER_CLASS}`}>
        <p className="text-[11px] font-medium tracking-[0.24em] text-white uppercase">
          Get started
        </p>
        <h2
          id="marketing-closing-cta-heading"
          className="mt-4 font-[family-name:var(--font-display)] text-[2rem] leading-[1.12] font-semibold tracking-[-0.02em] text-white md:text-[3.2rem] md:leading-[1.08]"
        >
          Your next credential can start tonight
        </h2>
        <p className="mx-auto mt-5 max-w-lg text-[15px] leading-relaxed text-white md:text-base">
          Open the catalogue and start a free course now, follow a structured pathway, or book a
          Business Growth Day near you. No classroom required.
        </p>
        <div className="mt-10 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <Link
            href="/courses"
            className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-8 text-sm font-semibold text-[#0f5fa8] transition hover:bg-[#eef5fd]"
          >
            Browse the catalogue
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
          <Link
            href={`${ccwRoadshowPath}#booking`}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/60 px-7 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10"
          >
            <Ticket className="h-4 w-4" aria-hidden />
            Book Growth Days
          </Link>
          <Link
            href="/pathways"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/60 px-7 text-sm font-semibold text-white transition hover:border-white hover:bg-white/10"
          >
            <Compass className="h-4 w-4" aria-hidden />
            Find my pathway
          </Link>
        </div>
      </div>
    </section>
  );
}
