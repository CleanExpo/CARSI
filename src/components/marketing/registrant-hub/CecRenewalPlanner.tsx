'use client';

import { CalendarClock, CheckCircle2, CircleAlert, Clock3 } from 'lucide-react';
import Link from 'next/link';
import { useId, useMemo, useState } from 'react';

import { APPROVED_FOR_IICRC_CECS } from '@/lib/iicrc/approved-wording';
import {
  CEC_REQUIREMENTS,
  IICRC_RENEWALS_EMAIL,
  formatAuDate,
  planRenewal,
  type CertificationLevel,
} from '@/lib/marketing/registrant-hub';

function localIsoToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

const STATUS_COPY = {
  met: {
    label: 'Requirement met',
    tone: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    Icon: CheckCircle2,
  },
  'on-track': {
    label: 'Time on your side',
    tone: 'border-sky-200 bg-sky-50 text-sky-900',
    Icon: Clock3,
  },
  'due-soon': {
    label: 'Due within six months',
    tone: 'border-amber-200 bg-amber-50 text-amber-900',
    Icon: CalendarClock,
  },
  overdue: {
    label: 'Past your cycle end',
    tone: 'border-rose-200 bg-rose-50 text-rose-900',
    Icon: CircleAlert,
  },
} as const;

/**
 * CEC renewal planner. Runs entirely in the browser: nothing typed here is sent or stored.
 * The maths lives in `planRenewal` so it is unit-tested once and shared.
 */
export function CecRenewalPlanner() {
  const ids = useId();
  const [level, setLevel] = useState<CertificationLevel>('technician');
  const [cycleStart, setCycleStart] = useState('');
  const [logged, setLogged] = useState('0');

  const plan = useMemo(() => {
    if (!cycleStart) return null;
    return planRenewal({ level, cycleStart, logged: Number(logged), today: localIsoToday() });
  }, [level, cycleStart, logged]);

  const rule = CEC_REQUIREMENTS[level];
  const status = plan ? STATUS_COPY[plan.status] : null;

  return (
    <div className="grid gap-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm md:grid-cols-[1fr_1.1fr] md:p-8">
      <form
        className="space-y-5"
        onSubmit={(e) => e.preventDefault()}
        aria-label="CEC renewal planner"
      >
        <div>
          <label htmlFor={`${ids}-level`} className="block text-sm font-semibold text-slate-900">
            Your certification level
          </label>
          <select
            id={`${ids}-level`}
            value={level}
            onChange={(e) => setLevel(e.target.value as CertificationLevel)}
            className="mt-2 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-[#2490ed] focus:ring-2 focus:ring-[#2490ed]/30 focus:outline-none"
          >
            {(Object.keys(CEC_REQUIREMENTS) as CertificationLevel[]).map((key) => (
              <option key={key} value={key}>
                {CEC_REQUIREMENTS[key].label} — {CEC_REQUIREMENTS[key].cecs} CECs every{' '}
                {CEC_REQUIREMENTS[key].years} years
              </option>
            ))}
          </select>
          <p className="mt-2 text-xs text-slate-500">
            Rule as published by the IICRC.{' '}
            <a href={rule.source} target="_blank" rel="noopener noreferrer" className="underline">
              Check it on iicrc.org
            </a>
            .
          </p>
        </div>

        <div>
          <label htmlFor={`${ids}-start`} className="block text-sm font-semibold text-slate-900">
            When did your current CEC renewal cycle start?
          </label>
          <input
            id={`${ids}-start`}
            type="date"
            value={cycleStart}
            onChange={(e) => setCycleStart(e.target.value)}
            className="mt-2 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-[#2490ed] focus:ring-2 focus:ring-[#2490ed]/30 focus:outline-none"
          />
          <p className="mt-2 text-xs text-slate-500">
            Usually your certification date or your last CEC renewal. Your IICRC renewal notice
            shows your CEC status.
          </p>
        </div>

        <div>
          <label htmlFor={`${ids}-logged`} className="block text-sm font-semibold text-slate-900">
            CEC hours already completed this cycle
          </label>
          <input
            id={`${ids}-logged`}
            type="number"
            inputMode="decimal"
            min={0}
            step={0.5}
            value={logged}
            onChange={(e) => setLogged(e.target.value)}
            className="mt-2 block min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-[#2490ed] focus:ring-2 focus:ring-[#2490ed]/30 focus:outline-none"
          />
        </div>
        <p className="text-xs text-slate-500">
          Nothing you enter leaves this page. It is not saved or sent anywhere.
        </p>
      </form>

      <div aria-live="polite" className="flex flex-col justify-between gap-5">
        {plan && status ? (
          <div className={`rounded-2xl border p-5 ${status.tone}`}>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <status.Icon className="h-5 w-5" aria-hidden />
              {status.label}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <dt className="text-xs tracking-wide uppercase opacity-80">Still to complete</dt>
                <dd className="font-[family-name:var(--font-display)] text-3xl font-semibold tabular-nums">
                  {plan.remaining}
                  <span className="text-base font-medium"> of {plan.required} CECs</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs tracking-wide uppercase opacity-80">Cycle ends</dt>
                <dd className="text-lg font-semibold">{formatAuDate(plan.dueDate)}</dd>
                <dd className="text-sm tabular-nums">
                  {plan.daysLeft >= 0
                    ? `${plan.daysLeft} days away`
                    : `${Math.abs(plan.daysLeft)} days ago`}
                </dd>
              </div>
            </dl>
            {plan.status === 'on-track' || plan.status === 'due-soon' ? (
              <p className="mt-4 text-sm">
                That is about <strong className="tabular-nums">{plan.perMonth}</strong> CEC hours a
                month from today.
              </p>
            ) : null}
            {plan.status === 'overdue' ? (
              <p className="mt-4 text-sm">
                Contact the IICRC before you do anything else. It can tell you where your
                certification stands and what it needs.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">
            Enter the date your current cycle started to see what is due and by when.
          </div>
        )}

        <div className="text-sm text-slate-700">
          <p className="font-semibold text-slate-900">When you have your hours</p>
          <p className="mt-1">
            Email each Certificate of Completion to{' '}
            <a
              href={`mailto:${IICRC_RENEWALS_EMAIL}`}
              className="font-medium text-[#146fc2] underline"
            >
              {IICRC_RENEWALS_EMAIL}
            </a>{' '}
            yourself. Need hours?{' '}
            <Link href="/iicrc-cec-courses" className="font-medium text-[#146fc2] underline">
              See CARSI courses {APPROVED_FOR_IICRC_CECS}
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
