'use client';

import { Loader2 } from 'lucide-react';
import { useState } from 'react';

import { CoachingTextArea } from '@/components/coaching-portal/coaching-form-primitives';
import {
  coachingCard,
  coachingCardTitle,
  coachingMuted,
  coachingPrimaryBtn,
} from '@/components/coaching-portal/coaching-ui';
import { useCoachingPortal } from '@/components/coaching-portal/CoachingPortalContext';
import { COACHING_SESSION_PREP_MIN_LENGTH } from '@/lib/coaching-portal/session-prep';

export function CoachingSessionPrepCard() {
  const { access } = useCoachingPortal();
  const [notes, setNotes] = useState(access.workspace.sessionPrepNotes);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<'notified' | 'saved' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const trimmedLen = notes.trim().length;
  const tooShort = trimmedLen > 0 && trimmedLen < COACHING_SESSION_PREP_MIN_LENGTH;

  async function save() {
    if (!access.canEdit) return;
    if (notes.trim().length < COACHING_SESSION_PREP_MIN_LENGTH) {
      setError(`Add at least ${COACHING_SESSION_PREP_MIN_LENGTH} characters so Phill can prepare.`);
      return;
    }
    setSaving(true);
    setError(null);
    setSaved(null);
    try {
      const res = await fetch('/api/coaching/portal/session-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes, notifyCoach: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        detail?: string;
        coachNotified?: boolean;
      };
      if (!res.ok) {
        setError(data.detail ?? 'Could not save.');
        return;
      }
      setSaved(data.coachNotified ? 'notified' : 'saved');
    } catch {
      setError('Could not save.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={`${coachingCard} mt-4`} data-testid="coaching-session-prep">
      <h2 className={coachingCardTitle}>Session prep</h2>
      <p className={`mt-2 ${coachingMuted}`}>
        What do you want to grill on this month? Wins, blockers, numbers, and decisions — Phill
        receives this when you save.
      </p>
      <div className="mt-4">
        <CoachingTextArea
          label="Topics for your next call"
          rows={5}
          value={notes}
          disabled={!access.canEdit}
          placeholder="e.g. Quote conversion dropped, need help with Google reviews, hiring first employee…"
          onChange={setNotes}
        />
      </div>
      {access.canEdit ? (
        <>
          <p className={`mt-2 text-xs ${tooShort ? 'text-amber-300/90' : coachingMuted}`}>
            {trimmedLen}/{COACHING_SESSION_PREP_MIN_LENGTH} characters minimum
          </p>
          <button
            type="button"
            className={`mt-4 ${coachingPrimaryBtn}`}
            disabled={saving || trimmedLen < COACHING_SESSION_PREP_MIN_LENGTH}
            onClick={() => void save()}
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save & notify Phill
          </button>
        </>
      ) : null}
      {saved ? (
        <p role="status" className="mt-3 text-sm font-medium text-emerald-400/95">
          {saved === 'notified'
            ? 'Saved. Phill has been emailed.'
            : 'Saved. The email to Phill did not go out, but your notes are here for your call.'}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {error}
        </p>
      ) : null}
    </section>
  );
}
