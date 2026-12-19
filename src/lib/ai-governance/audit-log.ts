import type { AiWorkflowId } from './types';

/** Diagnostic only — never log message bodies (licence risk). */
export function logAiProcessingBlocked(opts: {
  workflow: AiWorkflowId;
  code: string;
  where?: string;
}): void {
  console.warn('[ai-governance] blocked provider transmission', {
    workflow: opts.workflow,
    code: opts.code,
    where: opts.where ?? null,
  });
}