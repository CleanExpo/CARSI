'use client';

import { useState, useMemo } from 'react';
import { Calculator, GraduationCap, BookOpen, Award, ChevronRight, Info } from 'lucide-react';
import Link from 'next/link';

import { IICRC_DISCIPLINE_LONG } from '@/lib/iicrc-discipline-display';
import { getCecApprovalEntries, isCecApprovalCurrent } from '@/lib/seed/cec-approvals';
import { APPROVED_FOR_IICRC_CECS } from '@/lib/iicrc/approved-wording';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

/* ----------------------------------------
   IICRC CEC Requirements Data
   ---------------------------------------- */

type Discipline = 'WRT' | 'CRT' | 'ASD' | 'AMRT' | 'FSRT' | 'OCT' | 'CCT';
type CertLevel = 'none' | 'technician' | 'master';

interface DisciplineInfo {
  code: Discipline;
  name: string;
  description: string;
  /**
   * IICRC renewal rule (https://iicrc.org/ausfaqs/, checked 18/10/2026): 14 CECs every four
   * years; Master and Inspector certifications 14 CECs every two years.
   */
  cecsPerCycle: Record<CertLevel, number>;
  cycleLengthYears: number;
}

export const DISCIPLINES: DisciplineInfo[] = [
  {
    code: 'WRT',
    name: IICRC_DISCIPLINE_LONG.WRT,
    description: 'Flood damage, burst pipes, storm recovery',
    cecsPerCycle: { none: 0, technician: 14, master: 14 },
    cycleLengthYears: 4,
  },
  {
    code: 'CRT',
    name: IICRC_DISCIPLINE_LONG.CRT,
    description:
      'Carpet colour correction (an IICRC certification; CARSI sells no colour-repair course)',
    cecsPerCycle: { none: 0, technician: 14, master: 14 },
    cycleLengthYears: 4,
  },
  {
    code: 'ASD',
    name: IICRC_DISCIPLINE_LONG.ASD,
    description: 'Advanced moisture control for structural elements',
    cecsPerCycle: { none: 0, technician: 14, master: 14 },
    cycleLengthYears: 4,
  },
  {
    code: 'AMRT',
    name: IICRC_DISCIPLINE_LONG.AMRT,
    description: 'Mould assessment and remediation',
    cecsPerCycle: { none: 0, technician: 14, master: 14 },
    cycleLengthYears: 4,
  },
  {
    code: 'FSRT',
    name: IICRC_DISCIPLINE_LONG.FSRT,
    description: 'Post-fire cleanup and deodorisation',
    cecsPerCycle: { none: 0, technician: 14, master: 14 },
    cycleLengthYears: 4,
  },
  {
    code: 'OCT',
    name: IICRC_DISCIPLINE_LONG.OCT,
    description: 'Identifying and neutralising odour sources',
    cecsPerCycle: { none: 0, technician: 14, master: 14 },
    cycleLengthYears: 4,
  },
  {
    code: 'CCT',
    name: IICRC_DISCIPLINE_LONG.CCT,
    description: 'Carpet cleaning in homes and commercial premises',
    cecsPerCycle: { none: 0, technician: 14, master: 14 },
    cycleLengthYears: 4,
  },
];

export const CERT_LEVELS: { value: CertLevel; label: string; description: string }[] = [
  {
    value: 'none',
    label: 'No Current Certification',
    description: 'Starting fresh — earn your first credential',
  },
  { value: 'technician', label: 'Technician', description: '14 CECs every four years' },
  { value: 'master', label: 'Master Technician', description: '14 CECs every two years' },
];

/* ----------------------------------------
   CEC Calculator Component
   ---------------------------------------- */

/**
 * How many CARSI courses with an IICRC CEC approval in force now it takes to reach `remaining`
 * CECs, counting the largest approvals first. Read from data/seed/cec-approvals.json each time
 * the calculator works it out, so a lapsed approval stops counting. `enough` is false when every
 * current approval together falls short; `approvedCourses` is how many approvals are current.
 */
export function approvedCoursesNeeded(
  remaining: number,
  now: Date = new Date()
): { courses: number; enough: boolean; approvedCourses: number } {
  const hours = getCecApprovalEntries()
    .filter((e) => isCecApprovalCurrent(e, now))
    .map((e) => e.approvedHours as number)
    .sort((a, b) => b - a);
  let total = 0;
  let courses = 0;
  for (const h of hours) {
    if (total >= remaining) break;
    total += h;
    courses += 1;
  }
  return { courses, enough: total >= remaining, approvedCourses: hours.length };
}

/** Public list of CARSI courses with a current IICRC CEC approval; each row links to enrolment. */
/**
 * Every link under a result wraps instead of overflowing: no fixed height, no nowrap, never
 * wider than the result. One owner, so a new link cannot miss it (narrow phones, large text).
 */
export const WRAPPING_LINK = 'h-auto min-w-0 max-w-full whitespace-normal py-2 text-left';

export const APPROVED_CEC_COURSES_HREF = '/iicrc-cec-courses';

/** Takes a learner from "how many CECs I still need" straight to the courses that count. */
export function ApprovedCecCoursesLink() {
  return (
    <Button
      asChild
      variant="glow"
      size="sm"
      className={`${WRAPPING_LINK} bg-[#0f5fa8] text-white hover:bg-[#0b4e88]`}
    >
      <Link href={APPROVED_CEC_COURSES_HREF}>
        See CARSI courses {APPROVED_FOR_IICRC_CECS}
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </Button>
  );
}

/** The calculator's result for one set of inputs, or null until both selects are chosen. */
export function computeCecResult(
  discipline: Discipline | '',
  certLevel: CertLevel | '',
  cecsEarned: number,
  now: Date = new Date()
) {
  if (!discipline || !certLevel) return null;

  const disc = DISCIPLINES.find((d) => d.code === discipline);
  if (!disc) return null;

  const required = disc.cecsPerCycle[certLevel];
  const remaining = Math.max(0, required - cecsEarned);
  const approved = approvedCoursesNeeded(remaining, now);

  return {
    discipline: disc,
    required,
    remaining,
    coursesNeeded: approved.courses,
    enoughApproved: approved.enough,
    approvedCourses: approved.approvedCourses,
    isComplete: remaining === 0 && certLevel !== 'none',
    progress: required > 0 ? Math.min(100, Math.round((cecsEarned / required) * 100)) : 0,
  };
}

/**
 * The actions under an in-progress result. The approved-courses link leads, but only while at
 * least one CARSI course has a current IICRC approval: with none it would open an empty list.
 * The discipline browse link always follows. Each accessible name starts with the visible text.
 */
export function CecResultActions({
  disciplineCode,
  approvedCourses,
}: {
  disciplineCode: Discipline;
  approvedCourses: number;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {approvedCourses > 0 ? <ApprovedCecCoursesLink /> : null}
      <Button asChild variant="outline" size="sm" className={`${WRAPPING_LINK} text-slate-800`}>
        <Link
          href={`/courses?discipline=${disciplineCode}`}
          aria-label="Browse related CARSI courses (CEC hours apply only to courses the IICRC has approved)"
        >
          Browse related CARSI courses
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Button>
    </div>
  );
}

export function CECCalculator() {
  const [discipline, setDiscipline] = useState<Discipline | ''>('');
  const [certLevel, setCertLevel] = useState<CertLevel | ''>('');
  const [cecsEarned, setCecsEarned] = useState<number>(0);

  const result = useMemo(
    () => computeCecResult(discipline, certLevel, cecsEarned),
    [discipline, certLevel, cecsEarned]
  );

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5 flex items-center gap-3">
        <div
          className="flex h-10 w-10 items-center justify-center rounded-lg"
          style={{ background: '#eef7ff' }}
          aria-hidden="true"
        >
          <Calculator className="h-5 w-5" style={{ color: '#2490ed' }} />
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-950">
            Calculate Your CEC Needs
          </h2>
          <p className="text-xs text-slate-600">
            Find out how many Continuing Education Credits you need
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {/* Discipline selector */}
        <div className="space-y-2">
          <Label
            htmlFor="cec-discipline"
            className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
          >
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            Target Discipline
          </Label>
          <Select value={discipline} onValueChange={(val) => setDiscipline(val as Discipline)}>
            <SelectTrigger
              id="cec-discipline"
              className="h-10 border-slate-300 bg-white text-sm text-slate-900"
            >
              <SelectValue placeholder="Select discipline" />
            </SelectTrigger>
            <SelectContent className="border-slate-200 bg-white text-slate-900">
              {DISCIPLINES.map((d) => (
                <SelectItem key={d.code} value={d.code} className="text-sm">
                  <span className="font-medium">{d.code}</span>
                  <span className="ml-1.5 text-slate-600">— {d.name}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Certification level */}
        <div className="space-y-2">
          <Label
            htmlFor="cec-level"
            className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
          >
            <Award className="h-3.5 w-3.5" aria-hidden="true" />
            Current Certification
          </Label>
          <Select value={certLevel} onValueChange={(val) => setCertLevel(val as CertLevel)}>
            <SelectTrigger
              id="cec-level"
              className="h-10 border-slate-300 bg-white text-sm text-slate-900"
            >
              <SelectValue placeholder="Select level" />
            </SelectTrigger>
            <SelectContent className="border-slate-200 bg-white text-slate-900">
              {CERT_LEVELS.map((l) => (
                <SelectItem key={l.value} value={l.value} className="text-sm">
                  {l.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* CECs already earned */}
        <div className="space-y-2">
          <Label
            htmlFor="cec-earned"
            className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            CECs Earned This Cycle
          </Label>
          <Input
            id="cec-earned"
            type="number"
            min={0}
            max={99}
            value={cecsEarned}
            onChange={(e) => setCecsEarned(Math.max(0, parseInt(e.target.value) || 0))}
            className="h-10 border-slate-300 bg-white text-sm text-slate-900"
          />
        </div>
      </div>

      {/* Results */}
      {result && (
        <div
          className="mt-5 rounded-lg p-4"
          style={{
            background: '#f8fafc',
            border: '1px solid rgba(15,23,42,0.08)',
          }}
        >
          {certLevel === 'none' ? (
            /* New certification path */
            <div className="space-y-3">
              <div className="flex items-start gap-2">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: '#2490ed' }}
                  aria-hidden="true"
                />
                <p className="text-sm leading-relaxed text-slate-700">
                  IICRC certification is obtained only through IICRC-approved schools and
                  examinations; CARSI does not deliver it. CARSI courses build the underlying
                  knowledge. Once certified, the IICRC requires{' '}
                  <strong style={{ color: '#ed9d24' }}>14 CECs</strong> every four years, or every
                  two years for Master and Inspector certifications.
                </p>
              </div>
              <Button
                asChild
                variant="glow"
                size="sm"
                className={`${WRAPPING_LINK} bg-[#0f5fa8] text-white hover:bg-[#0b4e88]`}
              >
                <Link
                  href={`/courses?discipline=${result.discipline.code}`}
                  aria-label={`Browse related CARSI courses: ${result.discipline.name}`}
                >
                  Browse related CARSI courses
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          ) : result.isComplete ? (
            /* Cycle complete */
            <div className="flex items-start gap-3">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                style={{ background: 'rgba(39,174,96,0.15)' }}
                aria-hidden="true"
              >
                <Award className="h-5 w-5" style={{ color: '#27ae60' }} />
              </div>
              <div>
                <p className="text-sm font-semibold" style={{ color: '#27ae60' }}>
                  Cycle Complete
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  You have met the {result.required} CEC requirement for your{' '}
                  {result.discipline.code} {certLevel === 'master' ? 'Master ' : ''}Technician
                  certification this cycle. Keep learning to stay ahead.
                </p>
              </div>
            </div>
          ) : (
            /* In-progress path */
            <div className="space-y-4">
              {/* Progress bar */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700">
                    {cecsEarned} of {result.required} CECs
                  </span>
                  <span className="text-xs font-semibold" style={{ color: '#0f5fa8' }}>
                    {result.progress}%
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full"
                  style={{ background: '#dbe7f3' }}
                  role="progressbar"
                  aria-valuenow={result.progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`CEC progress: ${result.progress}% complete`}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${result.progress}%`,
                      background: 'linear-gradient(90deg, #0f5fa8, #38b8ff)',
                      boxShadow: '0 0 12px rgba(15,95,168,0.25)',
                    }}
                  />
                </div>
              </div>

              {/* Stats row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg p-3 text-center" style={{ background: '#eef7ff' }}>
                  <p className="text-lg font-bold" style={{ color: '#0f5fa8' }}>
                    {result.remaining}
                  </p>
                  <p className="text-xs text-slate-600">CECs needed</p>
                </div>
                <div
                  className="rounded-lg p-3 text-center"
                  style={{ background: 'rgba(237,157,36,0.08)' }}
                >
                  <p className="text-lg font-bold" style={{ color: '#ed9d24' }}>
                    {result.coursesNeeded}
                  </p>
                  <p className="text-xs text-slate-600">
                    {result.enoughApproved
                      ? 'CARSI courses with a current IICRC approval'
                      : `more than the ${result.approvedCourses} CARSI courses with a current IICRC approval provide`}
                  </p>
                </div>
              </div>

              <CecResultActions
                disciplineCode={result.discipline.code}
                approvedCourses={result.approvedCourses}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
