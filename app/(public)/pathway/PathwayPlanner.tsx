'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { ArrowRight, ClipboardCheck } from 'lucide-react';
import { COURSE_CTA_EVENT } from '@/lib/analytics/carsi-events';
import { INDIVIDUAL_MEMBERSHIP, annualPriceLabel } from '@/lib/lms/membership-prices';
import { membershipEnrolPath } from '@/lib/seo/enrol-links';
import {
  budgetEstimate,
  fields,
  hundredths,
  readiness,
  recommend,
  roles,
  startBudget,
  type PublishedOption,
} from '@/lib/marketing/pathway-planner';

const money = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' });
const link =
  'font-semibold text-[#095c9d] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4';
const control =
  'mt-2 block min-h-12 w-full min-w-0 rounded-lg border border-slate-400 bg-white px-3 py-2 text-base text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 aria-invalid:border-red-700';
const heading = 'font-[family-name:var(--font-display)] text-2xl font-semibold text-slate-950';
const card = 'rounded-2xl border border-slate-200 bg-white p-5 sm:p-8';
const button =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-[#095c9d] px-5 py-3 font-semibold text-white motion-safe:transition-colors hover:bg-[#064678] focus-visible:outline-2 focus-visible:outline-offset-4';

// Controlled inputs cannot preserve edits made before React attaches handlers.
const subscribeToHydration = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function PathwayPlanner({
  courses,
  enabled,
}: {
  courses: PublishedOption[];
  enabled: boolean;
}) {
  const interactive = useSyncExternalStore(subscribeToHydration, clientReady, serverReady);
  const [role, setRole] = useState('');
  const [confidence, setConfidence] = useState('');
  const [budget, setBudget] = useState(startBudget);
  // A single-line input silently removes line breaks. Reject a column of amounts
  // before it becomes one larger figure, without retaining pasted content.
  type Field = keyof typeof fields;
  const [multiline, setMultiline] = useState<Partial<Record<Field, boolean>>>({});
  function checkTransfer(key: Field, text: string, event: { preventDefault(): void }) {
    if (!/[\r\n\u2028\u2029]/.test(text.trim())) return;
    event.preventDefault();
    setMultiline((previous) => ({ ...previous, [key]: true }));
  }
  const selected = role === '' ? undefined : roles[Number(role)];
  const ready = confidence === '' ? undefined : readiness[Number(confidence)];
  const options = selected && ready ? recommend(selected, confidence === '2', courses) : [];
  const totals = Object.values(multiline).some(Boolean) ? null : budgetEstimate(budget);
  return (
    <div className="space-y-8 pb-16">
      <noscript>
        Enable JavaScript to use the planner or browse the course catalogue below.
      </noscript>
      <section aria-labelledby="self-check" className="grid gap-5 lg:grid-cols-2">
        <div className={card}>
          <h2 className={heading} id="self-check">
            Your role on a water damage job
          </h2>
          <label className="mt-6 block font-semibold" htmlFor="role">
            Which role fits you best?
          </label>
          <select
            disabled={!interactive}
            className={control}
            value={role}
            id="role"
            onChange={(e) => setRole(e.target.value)}
          >
            <option value="">Select your role</option>
            {roles.map((r, i) => (
              <option value={i} key={r.name}>
                {r.name}
              </option>
            ))}
          </select>
          <label className="mt-6 block font-semibold" htmlFor="confidence">
            Can you explain what was checked, what remains unknown and who follows up?
          </label>
          <select
            disabled={!interactive}
            className={control}
            id="confidence"
            value={confidence}
            onChange={(e) => setConfidence(e.target.value)}
          >
            <option value="">Choose your confidence level</option>
            {readiness.map((r, i) => (
              <option value={i} key={r.label}>
                {r.label}
              </option>
            ))}
          </select>
          <p className="mt-5 text-sm leading-6 text-slate-600">
            Your answers stay on this page. This self-check suggests practice and study. It does not
            assess workplace competence or award a qualification.
          </p>
        </div>
        <div
          id="recommendation"
          aria-live="polite"
          aria-atomic="true"
          className="rounded-2xl border border-sky-200 bg-sky-50 p-5 sm:p-8"
        >
          <p className="mb-4 flex items-center gap-2 font-semibold text-[#095c9d]">
            <ClipboardCheck size={20} aria-hidden /> Your next step
          </p>
          {role && confidence && selected && ready ? (
            <>
              <h2 className={heading}>{selected.task}</h2>
              <p className="mt-3 leading-7">{ready.action}</p>
              <p className="mt-3 leading-7">{selected.practice}</p>
              {options.length > 0 ? (
                <>
                  <h3 className="mt-5 font-semibold">Suggested study order</h3>
                  <ol className="mt-2 list-decimal space-y-2 pl-5">
                    {options.map((c) => (
                      <li key={c.slug}>
                        <Link
                          className={link}
                          href={'/courses/' + c.slug}
                          prefetch={false}
                          data-carsi-event={COURSE_CTA_EVENT}
                          data-carsi-context="hub:pathway:course"
                        >
                          {c.title}
                        </Link>
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                <p className="mt-4">
                  We couldn’t confirm a published course match. Check the catalogue for current
                  options.
                </p>
              )}
            </>
          ) : (
            <>
              <h2 className={heading}>Try a kitchen leak handover</h2>
              <p className="mt-3 leading-7">
                A technician checked the exposed floor but could not inspect beneath the cabinets.
                The owner asks whether the kitchen is dry.
              </p>
              <p className="mt-4 leading-7">
                Choose both answers to see how to handle this example in your role.
              </p>
            </>
          )}
          <Link
            id="catalogue"
            className={link + ' mt-5 inline-block'}
            href="/courses"
            data-carsi-event={COURSE_CTA_EVENT}
            data-carsi-context="hub:pathway:catalogue"
          >
            Browse all courses
          </Link>
        </div>
      </section>

      <section className={card + ' scroll-mt-28'} id="budget" aria-labelledby="cost-heading">
        <h2 className={heading} id="cost-heading">
          Budget for one learner over 12 months
        </h2>
        <p className="mt-3 max-w-3xl leading-7 text-slate-700">
          Enter your own external training quote in Australian dollars, including GST where
          applicable. Include paid study time on both sides. Leave optional costs at zero to exclude
          them.
        </p>
        <div className="mt-6 grid gap-8 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <div className="grid items-end gap-4 sm:grid-cols-2">
              {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => {
                const n = hundredths(budget[k]);
                const hours = k.endsWith('Hours');
                const bad =
                  !!multiline[k] ||
                  (!(k === 'quote' && budget[k] === '') && (n === null || (hours && n > 876000)));
                return (
                  <div key={k}>
                    <label htmlFor={k} className="font-medium">
                      {fields[k]} {hours ? '(h)' : '(AUD)'}
                    </label>
                    <input
                      disabled={!interactive}
                      id={k}
                      autoComplete="off"
                      type="text"
                      inputMode="decimal"
                      className={control + ' tabular-nums'}
                      value={budget[k]}
                      placeholder={k === 'quote' ? 'Enter your quote' : undefined}
                      aria-invalid={bad}
                      aria-describedby={bad ? k + '-error' : undefined}
                      onPaste={(e) => checkTransfer(k, e.clipboardData.getData('text/plain'), e)}
                      onDrop={(e) => checkTransfer(k, e.dataTransfer.getData('text/plain'), e)}
                      onInput={(e) => {
                        const value = e.currentTarget.value;
                        setMultiline((previous) =>
                          previous[k] ? { ...previous, [k]: false } : previous
                        );
                        setBudget((previous) => ({ ...previous, [k]: value }));
                      }}
                    />
                    {bad && (
                      <p id={k + '-error'} className="mt-1 text-sm text-red-800">
                        {multiline[k] ? (
                          'Enter one amount at a time. Edit this field or reset the budget.'
                        ) : (
                          <>
                            Use 0 to {hours ? '8760' : '999999.99'} with up to two decimal places,
                            without commas.
                          </>
                        )}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            <button
              disabled={!interactive}
              type="button"
              onClick={() => {
                setBudget(startBudget);
                setMultiline({});
              }}
              className={link + ' mt-4 min-h-11'}
            >
              Reset budget
            </button>
          </div>
          <div className="rounded-xl bg-slate-50 p-5 sm:p-6">
            <h3 className="text-lg font-semibold">Individual membership</h3>
            <p className="mt-1 text-3xl font-semibold tabular-nums">
              {annualPriceLabel(INDIVIDUAL_MEMBERSHIP)}
            </p>
            <p className="mt-2 text-sm text-slate-700">
              AUD including GST. One learner gets 12 months of access to all published CARSI
              courses.
            </p>
            <div
              className="my-5 border-y border-slate-300 py-4"
              aria-live="polite"
              aria-atomic="true"
            >
              {totals ? (
                <dl className="space-y-4">
                  <div>
                    <dt>CARSI including your extras and paid time</dt>
                    <dd
                      id="annual-total"
                      className="text-2xl font-semibold break-words tabular-nums"
                    >
                      {money.format(totals.annual / 100)}
                    </dd>
                  </div>
                  <div>
                    <dt>External training including extras and paid time</dt>
                    <dd
                      id="external-total"
                      className="text-2xl font-semibold break-words tabular-nums"
                    >
                      {money.format(totals.external / 100)}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p>
                  {budget.quote === ''
                    ? 'Enter a course fee to compare totals. Use 0 for free training.'
                    : 'Check the highlighted amounts to see your totals.'}
                </p>
              )}
            </div>
            <p className="mb-5 text-sm leading-6 text-slate-700">
              These budgets cover different learning outcomes. Check practical requirements, any
              separate exam fees and the credential each provider offers before deciding. You may
              need both options.
            </p>
            {enabled ? (
              <Link
                id="membership-cta"
                className={button}
                href={membershipEnrolPath()}
                data-carsi-event={COURSE_CTA_EVENT}
                data-carsi-context="hub:pathway:membership"
              >
                Review yearly membership <ArrowRight size={17} aria-hidden />
              </Link>
            ) : (
              <>
                <p className="mb-2">Yearly enrolment is currently unavailable.</p>
                <Link
                  className={link}
                  href="/pricing"
                  data-carsi-event={COURSE_CTA_EVENT}
                  data-carsi-context="hub:pathway:pricing"
                >
                  Check current pricing
                </Link>
              </>
            )}
          </div>
        </div>
      </section>
      <aside className="max-w-3xl leading-7">
        <h2 className={heading}>Practise with a sample job</h2>
        <p className="mt-3">
          To see how an inspection can become a report,{' '}
          <a
            id="report-check"
            className={link}
            rel="noopener noreferrer"
            href="https://restoreassist.app/?utm_source=carsi&utm_medium=referral&utm_campaign=perspective_to_purchase&utm_content=report_proof#overview"
          >
            explore RestoreAssist
          </a>
          . This optional software is a related business, sold separately. Use a fictional example
          without customer details.
        </p>
      </aside>
    </div>
  );
}
