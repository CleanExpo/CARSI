'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, Download, ExternalLink, Loader2 } from 'lucide-react';

import { APPROVED_FOR_IICRC_CECS_LABEL } from '@/lib/iicrc/approved-wording';
import {
  APPROVED_CEC_BY_DISCIPLINE_HEADING,
  approvedCecHoursLine,
  proofPackDates,
} from '@/lib/proof-pack-cec-wording';
import type { ProofPackPayload } from '@/types/proof-pack';

function formatGenerated(iso: string) {
  try {
    return new Date(iso).toLocaleString('en-AU', { dateStyle: 'long', timeStyle: 'short' });
  } catch {
    return iso;
  }
}

function TrainingRecordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('t')?.trim() ?? '';

  const [data, setData] = useState<ProofPackPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) {
      setError('This page needs a valid link. Ask the learner to copy it from My Credentials.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/public/proof-pack?t=${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { detail?: string };
        setError(j.detail ?? 'Could not load this record.');
        setData(null);
        return;
      }
      setData((await res.json()) as ProofPackPayload);
    } catch {
      setError('Network error. Try again later.');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- pre-existing RA-4192 rule promotion; behaviour-preserving suppression, real fix tracked separately
    load();
  }, [load]);

  const pdfHref = token ? `/api/public/proof-pack/pdf?t=${encodeURIComponent(token)}` : '#';

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
      <p className="text-[10px] font-semibold tracking-[0.22em] text-slate-600 dark:text-white/55 uppercase">
        CARSI verification
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white md:text-3xl">
        Training summary
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-white/55">
        For employer, HR, or insurer evidence. Each course links to a public credential check.
      </p>

      {loading && (
        <div className="mt-10 flex items-center gap-2 text-sm text-slate-600 dark:text-white/50">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          Loading record…
        </div>
      )}

      {!loading && error && (
        <div
          className="mt-10 flex gap-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-100/90"
          role="alert"
        >
          <AlertCircle className="h-5 w-5 shrink-0 text-amber-400" aria-hidden />
          <div>
            <p className="font-medium">{error}</p>
            <Link href="/login" className="mt-2 inline-block text-[#146fc2] dark:text-[#7ec5ff] hover:underline">
              Learner sign in
            </Link>
          </div>
        </div>
      )}

      {!loading && data && (
        <div className="mt-10 space-y-8">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[10px] font-semibold tracking-widest text-slate-600 dark:text-white/55 uppercase">
                  Learner
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-white">{data.learner_name}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold tracking-widest text-slate-600 dark:text-white/55 uppercase">
                  Email
                </dt>
                <dd className="mt-1 text-slate-700 dark:text-white/70">{data.learner_email}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold tracking-widest text-slate-600 dark:text-white/55 uppercase">
                  Issuer
                </dt>
                <dd className="mt-1 text-slate-700 dark:text-white/70">{data.issuing_organisation}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold tracking-widest text-slate-600 dark:text-white/55 uppercase">
                  Generated
                </dt>
                <dd className="mt-1 text-slate-700 dark:text-white/70">{formatGenerated(data.generated_at)}</dd>
              </div>
            </dl>
            <div className="mt-6 flex flex-wrap gap-4 border-t border-white/10 pt-6">
              <div>
                <p className="text-[10px] font-semibold tracking-widest text-slate-600 dark:text-white/55 uppercase">
                  Completed courses
                </p>
                <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">{data.summary.completed_courses}</p>
              </div>
              {/* GP-748: present only when a completed course is in the CEC approvals registry. */}
              {data.summary.total_cec_hours != null && (
                <div>
                  <p className="text-[10px] font-semibold tracking-widest text-slate-600 dark:text-white/55 uppercase">
                    {APPROVED_FOR_IICRC_CECS_LABEL}
                  </p>
                  <p className="mt-1 text-xl font-semibold text-[#146fc2] dark:text-[#7ec5ff]">
                    {data.summary.total_cec_hours} {data.summary.total_cec_hours === 1 ? 'hour' : 'hours'}
                  </p>
                </div>
              )}
            </div>
            <a
              href={pdfHref}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#146fc2] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1769b8]"
            >
              <Download className="h-4 w-4" aria-hidden />
              Download PDF pack
            </a>
          </div>

          {data.cec_by_discipline && data.cec_by_discipline.length > 0 && (
            <section aria-labelledby="cec-heading">
              <h2 id="cec-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
                {APPROVED_CEC_BY_DISCIPLINE_HEADING}
              </h2>
              <ul className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10">
                {data.cec_by_discipline.map((row) => (
                  <li
                    key={row.discipline}
                    className="flex items-center justify-between px-4 py-3 text-sm text-slate-700 dark:text-white/80"
                  >
                    <span className="font-mono text-xs text-slate-900 dark:text-white/90">{row.discipline}</span>
                    <span className="tabular-nums text-slate-600 dark:text-white/60">{row.cec_hours} hrs</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="courses-heading">
            <h2 id="courses-heading" className="text-sm font-semibold text-slate-900 dark:text-white">
              Completed courses &amp; credential IDs
            </h2>
            <ul className="mt-3 space-y-4">
              {data.credentials.map((c) => (
                <li
                  key={c.credential_id}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm"
                >
                  <p className="font-medium text-slate-900 dark:text-white">{c.course_title}</p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-white/55">
                    {c.cec_hours != null
                      ? `${[c.iicrc_discipline?.trim() || null, approvedCecHoursLine(c.cec_hours)].filter(Boolean).join(' · ')} · `
                      : ''}
                    {proofPackDates(c).join(' · ')}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-600 dark:text-white/55">ID {c.credential_id}</p>
                  <a
                    href={c.verification_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#146fc2] dark:text-[#7ec5ff] hover:underline"
                  >
                    Verify credential
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
            {data.credentials.length === 0 && (
              <p className="mt-3 text-sm text-slate-600 dark:text-white/55">No completed courses on this record.</p>
            )}
          </section>

          <p className="text-xs text-slate-600 dark:text-white/55">
            Shared links expire after a limited time and should be treated as confidential.
          </p>
        </div>
      )}
    </main>
  );
}

function TrainingRecordFallback() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
      <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-white/50">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        Loading…
      </div>
    </main>
  );
}

export default function TrainingRecordPage() {
  return (
    <Suspense fallback={<TrainingRecordFallback />}>
      <TrainingRecordContent />
    </Suspense>
  );
}
