'use client';

import { AlertCircle, Check, Cloud, Loader2, Save } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { learnWs } from '@/lib/lms/learn-workspace-ui';

type CheckpointStatus =
  | 'loading'
  | 'saved'
  | 'pending'
  | 'saving'
  | 'error'
  | 'conflict'
  | string;

export function LearnCheckpointBar({
  status,
  resettingDraft,
  checkpointReady,
  submittingQuiz,
  savingComplete,
  error,
  onSaveAndPause,
  onRetry,
  onDiscardReload,
  onResetDraft,
  showReset,
  showEmbeddedVideoNote,
  retryLabel,
}: {
  status: CheckpointStatus;
  resettingDraft: boolean;
  checkpointReady: boolean;
  submittingQuiz: boolean;
  savingComplete: boolean;
  error: string | null;
  onSaveAndPause: () => void;
  onRetry: () => void;
  onDiscardReload: () => void;
  onResetDraft: () => void;
  showReset: boolean;
  showEmbeddedVideoNote: boolean;
  retryLabel: string;
}) {
  const busy = resettingDraft || status === 'saving' || status === 'loading';
  const statusLabel = resettingDraft
    ? 'Resetting draft'
    : status === 'loading'
      ? 'Loading checkpoint'
      : status === 'saved'
        ? 'Saved'
        : status === 'pending'
          ? 'Pending save'
          : status === 'saving'
            ? 'Saving'
            : status === 'conflict'
              ? 'Checkpoint conflict'
              : 'Save not confirmed';

  return (
    <div className={learnWs.checkpoint} data-testid="checkpoint-controls">
      <span role="status" aria-live="polite" className="inline-flex items-center gap-2 text-slate-700">
        {busy ? (
          <Loader2 className="h-4 w-4 animate-spin text-[#146fc2]" aria-hidden />
        ) : ['error', 'conflict'].includes(status) ? (
          <AlertCircle className="h-4 w-4 text-amber-600" aria-hidden />
        ) : status === 'saved' ? (
          <Check className="h-4 w-4 text-emerald-600" aria-hidden />
        ) : (
          <Cloud className="h-4 w-4 text-slate-400" aria-hidden />
        )}
        <span className="font-medium">{statusLabel}</span>
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!checkpointReady || submittingQuiz || savingComplete || resettingDraft}
        onClick={onSaveAndPause}
        className="h-9 gap-1.5 rounded-full border-slate-200 bg-white text-slate-700"
      >
        <Save className="h-3.5 w-3.5" aria-hidden />
        Save and pause
      </Button>
      {status === 'error' ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry} className="h-9 rounded-full">
          {retryLabel}
        </Button>
      ) : null}
      {showEmbeddedVideoNote ? (
        <p className="w-full text-xs text-slate-500">
          Playback position is not saved for embedded video.
        </p>
      ) : null}
      {status === 'conflict' ? (
        <Button type="button" variant="outline" size="sm" onClick={onDiscardReload} className="h-9 rounded-full">
          Discard and reload
        </Button>
      ) : null}
      {showReset ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={resettingDraft || submittingQuiz || savingComplete}
          onClick={onResetDraft}
          className="h-9 rounded-full text-slate-600"
        >
          Reset draft
        </Button>
      ) : null}
      {error ? (
        <p role="alert" className="w-full text-sm text-red-600">
          {error}
        </p>
      ) : null}
    </div>
  );
}