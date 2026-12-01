import type { AiEligibilityVerdict, AiWorkflowId } from './types';

export class AiProcessingBlockedError extends Error {
  readonly code: Exclude<AiEligibilityVerdict, { eligible: true }>['code'];
  readonly userMessage: string;
  readonly where?: string;
  readonly workflow?: AiWorkflowId;

  constructor(
    verdict: Extract<AiEligibilityVerdict, { eligible: false }>,
    userMessage: string,
    workflow?: AiWorkflowId
  ) {
    super(verdict.reason);
    this.name = 'AiProcessingBlockedError';
    this.code = verdict.code;
    this.userMessage = userMessage;
    this.where = verdict.where;
    this.workflow = workflow;
  }
}