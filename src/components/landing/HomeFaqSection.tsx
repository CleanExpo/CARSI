'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PUBLIC_SHELL_INNER_CLASS } from '@/components/landing/public-shell-width';

interface Faq {
  question: string;
  answer: string;
}

/** Questions and answers, shared by every public page. Heading on the left, questions on the right. */
export function HomeFaqSection({
  faqs,
  title = 'Questions technicians ask before enrolling',
  lead = 'Straight answers about CECs, pacing, industries, and in-person events. If anything is still unclear, message CARSI support any time.',
}: {
  faqs: Faq[];
  title?: string;
  lead?: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section aria-labelledby="home-faq-heading" className="bg-white py-20 md:py-28">
      <div
        className={`${PUBLIC_SHELL_INNER_CLASS} grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-20`}
      >
        <div className="lg:sticky lg:top-28 lg:self-start">
          <h2
            id="home-faq-heading"
            className="font-[family-name:var(--font-display)] text-[2rem] leading-[1.08] font-semibold tracking-[-0.025em] text-balance text-slate-950 md:text-[2.9rem]"
          >
            {title}
          </h2>
          <p className="mt-5 max-w-md text-base leading-relaxed text-slate-600">{lead}</p>
          <Link
            href="/contact"
            className="mt-5 inline-flex min-h-11 items-center font-semibold text-[#146fc2] underline underline-offset-4 hover:text-[#0f5fa8]"
          >
            Message CARSI support
          </Link>
        </div>

        <ul className="border-t border-slate-300">
          {faqs.map((faq, index) => {
            const isOpen = openIndex === index;
            const buttonId = `home-faq-question-${index}`;
            const panelId = `home-faq-panel-${index}`;
            return (
              <li key={faq.question} className="border-b border-slate-300">
                <h3>
                  <button
                    type="button"
                    id={buttonId}
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    className="group flex w-full items-center justify-between gap-6 py-6 text-left focus-visible:ring-2 focus-visible:ring-[#146fc2] focus-visible:outline-none"
                  >
                    <span
                      className={`font-[family-name:var(--font-display)] text-lg leading-snug font-semibold tracking-[-0.01em] transition-colors md:text-[1.4rem] ${
                        isOpen ? 'text-[#146fc2]' : 'text-slate-950 group-hover:text-[#146fc2]'
                      }`}
                    >
                      {faq.question}
                    </span>
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                        isOpen
                          ? 'bg-[#146fc2] text-white'
                          : 'bg-[#e6f0fb] text-[#146fc2] group-hover:bg-[#cfe3f8]'
                      }`}
                      aria-hidden
                    >
                      <Plus
                        className={`h-5 w-5 transition-transform motion-reduce:transition-none ${isOpen ? 'rotate-45' : ''}`}
                      />
                    </span>
                  </button>
                </h3>
                {/* Every answer stays in the HTML (closed ones `hidden`): search and answer engines
                    read the server markup, and FAQPage answers must be on the page. */}
                <div id={panelId} role="region" aria-labelledby={buttonId} hidden={!isOpen}>
                  <p className="max-w-2xl pr-4 pb-7 text-base leading-relaxed whitespace-pre-line text-slate-600">
                    {faq.answer}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
