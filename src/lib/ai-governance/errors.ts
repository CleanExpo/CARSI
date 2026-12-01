import type { AiEligibilityVerdict } from './types';

export class AiProcessingBlockedError extends Error {
  readonly code: Exclude<AiEligibilityVerdict, { eligible: true }>['code'];
  readonly userMessage: string;
  readonly where?: string;

  constructor(
    verdict: Extract<AiEligibilityVerdict, { eligible: false }>,
    userMessage: string
  ) {
    super(verdict.reason);
    this.name = 'AiProcessingBlockedError';
    this.code = verdict.code;
    this.userMessage = userMessage;
    this.where = verdict.where;
  }
}