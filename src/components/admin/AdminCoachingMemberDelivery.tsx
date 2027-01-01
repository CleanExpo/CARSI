'use client';

import { CalendarPlus, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';

import {
  AdminCoachingField,
  AdminCoachingPrimaryBtn,
  AdminCoachingSecondaryBtn,
  AdminCoachingSection,
  AdminCoachingStatusPill,
  adminCoachingLabel,
  adminCoachingTextarea,
} from '@/components/admin/admin-coaching-ui';
import type { CoachingMemberDelivery } from '@/lib/server/carsi-coaching-member-delivery';

/** Posts one op for the member on screen. Resolves true only when the server saved it. */
export type PostOp = (op: string, extra?: Record<string, unknown>) => Promise<boolean>;

type Session = CoachingMemberDelivery['sessions'][number];

function when(iso: string): string {
  return new Date(iso).toLocaleString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

/** `datetime-local` holds the coach's own wall-clock time; the server only accepts an instant. */
function toInstant(local: string): string {
  const date = new Date(local);
  return local && !Number.isNaN(date.getTime()) ? date.toISOString() : '';
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function BookingForm({
  session,
  busy,
  onSubmit,
}: {
  session?: Session;
  busy: boolean;
  onSubmit: (fields: Record<string, unknown>) => Promise<boolean>;
}) {
  const [time, setTime] = useState(session ? toLocalInput(session.scheduledAt) : '');
  const [minutes, setMinutes] = useState(String(session?.durationMinutes ?? 60));
  const [url, setUrl] = useState(session?.meetingUrl ?? '');
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit({
          scheduledAt: toInstant(time),
          durationMinutes: Number(minutes),
          meetingUrl: url,
        }).then((saved) => {
          if (saved && !session) {
            setTime('');
            setUrl('');
          }
        });
      }}
    >
      <label className="block">
        <span className={adminCoachingLabel}>Date and time (your time, {zone})</span>
        <input
          type="datetime-local"
          name="scheduledAt"
          required
          className={AdminCoachingField}
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
      </label>
      <label className="block">
        <span className={adminCoachingLabel}>Length in minutes</span>
        <input
          type="number"
          name="durationMinutes"
          min={15}
          max={240}
          required
          className={AdminCoachingField}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
      </label>
      <label className="block">
        <span className={adminCoachingLabel}>Meeting link (optional)</span>
        <input
          type="url"
          name="meetingUrl"
          placeholder="https://"
          className={AdminCoachingField}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      <button type="submit" className={AdminCoachingPrimaryBtn} disabled={busy}>
        <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden />
        {session ? 'Save new time' : 'Add session'}
      </button>
    </form>
  );
}

function CompleteForm({
  busy,
  onSubmit,
}: {
  busy: boolean;
  onSubmit: (fields: Record<string, unknown>) => Promise<boolean>;
}) {
  const [summary, setSummary] = useState('');
  const [decisions, setDecisions] = useState('');
  const [followUp, setFollowUp] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit({
          summary,
          decisions: decisions.split('\n'),
          // Midday keeps the calendar date the same across Australian and New Zealand time zones.
          followUpAt: followUp ? toInstant(`${followUp}T12:00`) : '',
        });
      }}
    >
      <label className="block">
        <span className={adminCoachingLabel}>Summary (the member sees this)</span>
        <textarea
          name="summary"
          rows={4}
          required
          className={adminCoachingTextarea}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
        />
      </label>
      <label className="block">
        <span className={adminCoachingLabel}>Decisions, one per line</span>
        <textarea
          name="decisions"
          rows={3}
          className={adminCoachingTextarea}
          value={decisions}
          onChange={(e) => setDecisions(e.target.value)}
        />
      </label>
      <label className="block">
        <span className={adminCoachingLabel}>Follow-up date (optional)</span>
        <input
          type="date"
          name="followUpAt"
          className={AdminCoachingField}
          value={followUp}
          onChange={(e) => setFollowUp(e.target.value)}
        />
      </label>
      <button type="submit" className={AdminCoachingPrimaryBtn} disabled={busy}>
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
        Complete session
      </button>
    </form>
  );
}

function SessionRow({ session, busy, post }: { session: Session; busy: boolean; post: PostOp }) {
  const [open, setOpen] = useState<'complete' | 'move' | 'cancel' | null>(null);
  const scheduled = session.status === 'scheduled';
  const send = async (op: string, fields: Record<string, unknown> = {}) => {
    const saved = await post(op, { sessionId: session.id, ...fields });
    if (saved) setOpen(null);
    return saved;
  };

  return (
    <li className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-medium text-white">{when(session.scheduledAt)}</p>
        <AdminCoachingStatusPill
          tone={session.status === 'completed' ? 'good' : scheduled ? 'draft' : 'neutral'}
        >
          {session.status}
        </AdminCoachingStatusPill>
      </div>
      <p className="mt-1 text-sm text-slate-400">
        {session.durationMinutes} min with {session.coachName}
        {scheduled && !session.meetingUrl ? ' · no meeting link yet' : ''}
      </p>
      {session.summary ? (
        <p className="mt-2 text-sm whitespace-pre-wrap text-slate-300">{session.summary}</p>
      ) : null}
      {session.decisions.length > 0 ? (
        <ul className="mt-2 list-inside list-disc text-sm text-slate-400">
          {session.decisions.map((d, i) => (
            <li key={i}>{d}</li>
          ))}
        </ul>
      ) : null}
      {scheduled ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {(
            [
              ['complete', 'Complete'],
              ['move', 'Change time or link'],
              ['cancel', 'Cancel session'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-expanded={open === id}
              className={AdminCoachingSecondaryBtn}
              disabled={busy}
              onClick={() => setOpen(open === id ? null : id)}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {scheduled && open ? (
        <div className="mt-4 border-t border-white/[0.06] pt-4">
          {open === 'complete' ? (
            <CompleteForm busy={busy} onSubmit={(f) => send('complete-session', f)} />
          ) : open === 'move' ? (
            <BookingForm
              session={session}
              busy={busy}
              onSubmit={(f) => send('reschedule-session', f)}
            />
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-slate-300">
                This removes the session from the member&rsquo;s workspace and emails them that it
                is cancelled.
              </p>
              <button
                type="button"
                className={AdminCoachingPrimaryBtn}
                disabled={busy}
                onClick={() => void send('cancel-session')}
              >
                Yes, cancel it
              </button>
            </div>
          )}
        </div>
      ) : null}
    </li>
  );
}

export function AdminCoachingSessions({
  sessions,
  busy,
  post,
}: {
  sessions: Session[];
  busy: boolean;
  post: PostOp;
}) {
  return (
    <AdminCoachingSection
      title="Sessions"
      description="A session added here appears in the member's workspace and finishes their onboarding. They are emailed when you book, change, cancel or complete one."
      testId="admin-coaching-member-sessions"
    >
      <BookingForm busy={busy} onSubmit={(f) => post('book-session', f)} />
      {sessions.length > 0 ? (
        <ul className="mt-6 space-y-3">
          {sessions.map((s) => (
            <SessionRow key={s.id} session={s} busy={busy} post={post} />
          ))}
        </ul>
      ) : null}
    </AdminCoachingSection>
  );
}

export function AdminCoachingAssessmentReview({
  assessment,
  busy,
  post,
}: {
  assessment: CoachingMemberDelivery['assessment'];
  busy: boolean;
  post: PostOp;
}) {
  const [feedback, setFeedback] = useState(assessment?.feedback ?? '');
  const reviewed = assessment?.status === 'reviewed';
  return (
    <AdminCoachingSection
      title="Assessment"
      description="Your feedback shows on the member's home page once you mark the assessment reviewed."
      testId="admin-coaching-member-assessment"
    >
      {assessment ? (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void post('review-assessment', { feedback });
          }}
        >
          <AdminCoachingStatusPill tone={reviewed ? 'good' : 'warn'}>
            {reviewed ? 'Reviewed' : 'Waiting for review'}
          </AdminCoachingStatusPill>
          <label className="block">
            <span className={adminCoachingLabel}>Feedback for the member</span>
            <textarea
              name="feedback"
              rows={4}
              required
              className={adminCoachingTextarea}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
            />
          </label>
          <button type="submit" className={AdminCoachingPrimaryBtn} disabled={busy}>
            {reviewed ? 'Update feedback' : 'Mark reviewed'}
          </button>
        </form>
      ) : (
        <p className="text-sm text-slate-400">This member has not submitted an assessment yet.</p>
      )}
    </AdminCoachingSection>
  );
}

export function AdminCoachingPlanForm({
  plan,
  busy,
  post,
}: {
  plan: { status: string; focusTitle: string | null; focusDescription: string | null } | null;
  busy: boolean;
  post: PostOp;
}) {
  const [focusTitle, setFocusTitle] = useState(plan?.focusTitle ?? '');
  const [focusDescription, setFocusDescription] = useState(plan?.focusDescription ?? '');
  return (
    <form
      className="mt-5 space-y-4 border-t border-white/[0.06] pt-5"
      onSubmit={(e) => {
        e.preventDefault();
        void post('approve-plan', { focusTitle, focusDescription });
      }}
    >
      <label className="block">
        <span className={adminCoachingLabel}>Focus</span>
        <input
          name="focusTitle"
          required
          maxLength={500}
          className={AdminCoachingField}
          value={focusTitle}
          onChange={(e) => setFocusTitle(e.target.value)}
        />
      </label>
      <label className="block">
        <span className={adminCoachingLabel}>What it means for this member</span>
        <textarea
          name="focusDescription"
          rows={4}
          maxLength={4000}
          className={adminCoachingTextarea}
          value={focusDescription}
          onChange={(e) => setFocusDescription(e.target.value)}
        />
      </label>
      <button type="submit" className={AdminCoachingPrimaryBtn} disabled={busy}>
        {plan?.status === 'approved' ? 'Update approved plan' : 'Approve plan for the member'}
      </button>
    </form>
  );
}
