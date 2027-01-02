import { ArrowUpRight } from 'lucide-react';
import Link from 'next/link';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';
import { DISPLAY_XL } from '@/components/marketing/buttons';
import {
  carsiCoachingMonthlyPath,
  carsiCoachingMonthlyPriceLabel,
  carsiCoachingWorkshopPath,
} from '@/lib/marketing/carsi-coaching-monthly';

const OFFERS = [
  {
    title: 'Business coaching',
    body: `Marketing, direction and a living plan for the business you already have. A separate monthly program at ${carsiCoachingMonthlyPriceLabel}.`,
    href: carsiCoachingMonthlyPath,
  },
  {
    title: 'Start a carpet cleaning business',
    body: 'Equipment, chemistry, quoting and trust, in the order a new operator needs them.',
    href: '/start-carpet-cleaning-business',
  },
  {
    title: '2-Day Carpet Cleaning Workshop',
    body: 'Hands-on training in person with Carpet Cleaners Warehouse.',
    href: carsiCoachingWorkshopPath,
  },
];

/** The three offers beyond the course catalogue: one lead panel, two beside it. */
export function HomeBeyondSection() {
  return (
    <section aria-labelledby="home-beyond-heading" className="bg-white py-20 md:py-32">
      <div className={PUBLIC_SHELL_INNER_CLASS}>
        <h2 id="home-beyond-heading" className={`max-w-[14ch] text-slate-950 ${DISPLAY_XL}`}>
          Learn online. Grow the business.
        </h2>
        <ul className="mt-12 grid gap-4 md:mt-16 lg:h-[30rem] lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:grid-rows-2 lg:gap-5">
          {OFFERS.map((offer, i) => (
            <li
              key={offer.href}
              className={`relative min-h-[15rem] overflow-hidden rounded-[2rem] lg:min-h-0 ${
                i === 0 ? 'bg-[#146fc2] text-white lg:row-span-2' : 'bg-[#e6f0fb] text-slate-950'
              }`}
            >
              <Link
                href={offer.href}
                className="group absolute inset-0 rounded-[2rem] focus-visible:ring-4 focus-visible:ring-[#071426] focus-visible:outline-none focus-visible:ring-inset"
              >
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 p-7 md:p-9">
                  <span>
                    <span
                      className={`block font-[family-name:var(--font-display)] leading-tight font-semibold tracking-[-0.02em] ${
                        i === 0 ? 'text-3xl md:text-5xl' : 'text-2xl md:text-3xl'
                      }`}
                    >
                      {offer.title}
                    </span>
                    <span
                      className={`mt-3 block max-w-md text-[15px] leading-relaxed ${i === 0 ? 'text-white' : 'text-slate-700'}`}
                    >
                      {offer.body}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="h-7 w-7 shrink-0 transition group-hover:translate-x-1 group-hover:-translate-y-1"
                    aria-hidden
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
