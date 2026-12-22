import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { CecPackBuyButton } from '@/components/cec-pack/CecPackBuyButton';
import {
  LANDING_DISPLAY_H2_CLASS,
  LANDING_LEAD_CLASS,
  PUBLIC_SHELL_INNER_CLASS,
} from '@/components/landing/public-shell-width';
import { CEC_PACK_PATH, currentCecPack } from '@/lib/cec-pack/pack';
import { CARSI_PROVIDER_STATUS } from '@/lib/iicrc/approved-wording';
import { isCecRenewalPackEnabled } from '@/lib/server/cec-pack-flag';
import { getCecPackOffer, type CecPackClass } from '@/lib/server/cec-pack-offer';

// The flag, prices and approvals are read on every request.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'CARSI Renewal Pack: 14 online classes, one payment',
  description:
    'Fourteen one-hour online CARSI classes, each approved for IICRC CECs, in one payment. Self-paced, with one tax invoice. Prices in AUD including GST.',
  alternates: { canonical: CEC_PACK_PATH },
};

/** Four views of one house, modelled for CARSI in scripts/blender/carsi_cutaway.py. */
const VIEWS = '/images/cec-pack';

const GROUPS: { title: string; slugs: number[]; image: string; alt: string }[] = [
  {
    title: 'Drying and moisture',
    slugs: [0, 1, 2, 3],
    image: `${VIEWS}/drying.webp`,
    alt: 'Cutaway room with moisture contours glowing in the wet plaster, an air mover pushing air across the damp floor and up the wall, and a dehumidifier',
  },
  {
    title: 'Running complex jobs',
    slugs: [4, 5, 6, 7],
    image: `${VIEWS}/jobs.webp`,
    alt: 'Side-on section through the whole house, showing the drying room, the contained room, the subfloor and the stumps together',
  },
  {
    title: 'Mould and indoor air',
    slugs: [8, 9, 10, 11, 12, 13],
    image: `${VIEWS}/air.webp`,
    alt: 'Contained room with airborne particles lit up as they drift from a damp wall towards a ducted air scrubber',
  },
];

const longDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

function ClassRow({ item }: { item: CecPackClass }) {
  return (
    <li className="flex items-baseline justify-between gap-6 border-t border-slate-200 py-4">
      <Link
        href={`/courses/${item.slug}`}
        className="text-[15px] font-semibold text-slate-900 underline-offset-4 hover:text-[#146fc2] hover:underline"
      >
        {item.title}
      </Link>
      <span className="shrink-0 text-right text-sm text-slate-500">
        {item.cecHours} CEC
        <span className="block text-xs">approved to {longDate(item.approvalExpiresAt)}</span>
      </span>
    </li>
  );
}

export default async function CecRenewalPackPage() {
  if (!isCecRenewalPackEnabled()) notFound();
  const pack = currentCecPack();
  const offer = await getCecPackOffer(pack).catch((error) => {
    console.error('[cec-pack] offer', error);
    return { available: false as const, reason: 'lookup failed' };
  });
  if (!offer.available) {
    return (
      <section className="bg-white py-24">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <h1 className={LANDING_DISPLAY_H2_CLASS}>The renewal pack is not available right now</h1>
          <p className={`mt-4 max-w-xl ${LANDING_LEAD_CLASS}`}>
            You can still choose individual classes that are approved for IICRC CECs.
          </p>
          <Link
            href="/iicrc-cec-courses"
            className="mt-6 inline-block font-semibold text-[#146fc2] underline"
          >
            See the classes
          </Link>
        </div>
      </section>
    );
  }

  const price = `$${offer.totalCents / 100}`;
  const each = offer.totalCents / 100 / offer.classes.length;

  return (
    <>
      {/* The section colour is the render's own background, so the house floats in the page. */}
      <section className="overflow-hidden bg-[#010e1e]">
        <div
          className={`${PUBLIC_SHELL_INNER_CLASS} grid gap-8 py-12 md:py-16 lg:grid-cols-[0.82fr_1.18fr] lg:items-center`}
        >
          <div className="relative z-10">
            <h1 className="max-w-2xl font-[family-name:var(--font-display)] text-[2.4rem] leading-[1.06] font-semibold tracking-[-0.025em] text-balance text-white md:text-[3.6rem]">
              Your {offer.totalCecs} CECs, sorted in one payment.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-pretty text-slate-300">
              Fourteen one-hour online classes, each approved for IICRC CECs. Do them on your phone
              or laptop, one at a time, whenever the job lets you.
            </p>
            <div className="mt-8 flex flex-wrap items-end gap-x-4 gap-y-1">
              <p className="font-[family-name:var(--font-display)] text-5xl font-semibold tracking-[-0.02em] text-white">
                {price}
              </p>
              <p className="pb-1 text-sm text-slate-300">
                AUD including GST. That is ${each} a class.
              </p>
            </div>
            <CecPackBuyButton label={`Buy the pack for ${price}`} className="mt-6" />
            <p className="mt-4 max-w-md text-sm text-slate-400">
              You need a free CARSI account, so your classes and certificates stay in one place.
            </p>
          </div>
          <Image
            src={`${VIEWS}/hero.webp`}
            alt="Australian brick veneer house sliced open at night: moisture contours in the walls, moving air and airborne particles are all visible"
            width={1600}
            height={1200}
            priority
            sizes="(min-width: 1024px) 60vw, 100vw"
            className="order-first h-auto w-full max-w-none lg:order-none lg:w-[112%]"
          />
        </div>
      </section>

      <section aria-labelledby="pack-classes" className="bg-[#fafbfc] py-14 md:py-20">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <h2 id="pack-classes" className={LANDING_DISPLAY_H2_CLASS}>
            What you get
          </h2>
          <p className={`mt-4 max-w-2xl ${LANDING_LEAD_CLASS}`}>
            {offer.totalCecs} CECs in total, counted from each class’s own approval. Every class
            ends with a short knowledge check and a certificate. Finish a class before its approval
            date for the hour to count. The first date is {longDate(offer.firstExpiry)}.
          </p>
          <div className="mt-10 grid gap-x-12 gap-y-10 lg:grid-cols-3">
            {GROUPS.map((group) => (
              <div key={group.title}>
                <Image
                  src={group.image}
                  alt={group.alt}
                  width={1500}
                  height={1000}
                  sizes="(min-width: 1024px) 30vw, 94vw"
                  className="mb-5 aspect-[3/2] w-full rounded-sm object-cover"
                />
                <h3 className="pb-3 text-lg font-semibold text-slate-950">{group.title}</h3>
                <ul className="border-b border-slate-200">
                  {group.slugs.map((i) => (
                    <ClassRow key={offer.classes[i]!.slug} item={offer.classes[i]!} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section
        aria-labelledby="pack-fit"
        className="border-t border-slate-200/70 bg-white py-14 md:py-20"
      >
        <div className={`${PUBLIC_SHELL_INNER_CLASS} grid gap-10 lg:grid-cols-2`}>
          <div>
            <h2 id="pack-fit" className={LANDING_DISPLAY_H2_CLASS}>
              Is {offer.totalCecs} what you need?
            </h2>
            <p className={`mt-4 max-w-xl ${LANDING_LEAD_CLASS}`}>
              The IICRC says Certified Technicians need 14 CECs every four years, and Master and
              Inspector certifications need 14 CECs every two years. Each CEC hour is one hour of
              approved education. If you already have some, buy only the classes you are missing.
            </p>
            <Link
              href="/registrant-hub#cec-planner"
              className="mt-5 inline-block font-semibold text-[#146fc2] underline"
            >
              Check how many you still need
            </Link>
          </div>
          <div className="space-y-4 text-[15px] leading-relaxed text-slate-600">
            <p>
              <strong className="text-slate-900">Already took one of these?</strong> We stop the
              sale before you pay and tell you which one, so you never pay for the same class twice.
            </p>
            <p>
              <strong className="text-slate-900">Yearly member?</strong> These classes are already
              in your membership. Open them from My Learning.
            </p>
            <p>
              <strong className="text-slate-900">Paying through your business?</strong> You get one
              tax invoice for the whole pack.
            </p>
          </div>
        </div>
      </section>

      <section className="border-t border-slate-200/70 bg-white py-10">
        <div className={PUBLIC_SHELL_INNER_CLASS}>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-600">
            {CARSI_PROVIDER_STATUS} The IICRC does not endorse any educational provider, product,
            offering, or service. The Institute expressly disclaims responsibility, endorsement, or
            warranty for third-party publications, products, certifications, or instruction. The
            approved status does not award IICRC Certification, only qualified continuing education
            hours.
          </p>
        </div>
      </section>
    </>
  );
}
