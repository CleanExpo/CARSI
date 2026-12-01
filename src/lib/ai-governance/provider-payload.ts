import type { OpenRouterMessage } from '@/lib/openrouter/client';

import type { AiTextField, AiWorkflowId } from './types';
import { AI_BLOCKED_MARGOT_MESSAGE, AI_BLOCKED_USER_MESSAGE } from './messages';
import { assertAiPayloadEligible } from './eligibility';

const WORKFLOW_USER_MESSAGE: Record<AiWorkflowId, string> = {
  margot_public_chat: AI_BLOCKED_MARGOT_MESSAGE,
  margot_frontdesk_stream: AI_BLOCKED_MARGOT_MESSAGE,
  course_builder: AI_BLOCKED_USER_MESSAGE,
  course_optimizer: AI_BLOCKED_USER_MESSAGE,
  coaching_onboarding_brief: AI_BLOCKED_USER_MESSAGE,
  coaching_monthly_review: AI_BLOCKED_USER_MESSAGE,
  review_reply_draft: AI_BLOCKED_USER_MESSAGE,
  unspecified: AI_BLOCKED_USER_MESSAGE,
};

export function openRouterMessagesToFields(messages: OpenRouterMessage[]): AiTextField[] {
  return messages.map((m, i) => ({
    text: typeof m.content === 'string' ? m.content : '',
    where: `message[${i}]:${m.role}`,
  }));
}

export function assertEligibleOpenRouterPayload(
  messages: OpenRouterMessage[],
  workflow: AiWorkflowId
): void {
  assertAiPayloadEligible(openRouterMessagesToFields(messages), {
    workflow,
    userMessage: WORKFLOW_USER_MESSAGE[workflow],
  });
}

export function assertEligibleAnthropicPayload(opts: {
  system: string;
  user: string;
  workflow: AiWorkflowId;
}): void {
  assertAiPayloadEligible(
    [
      { text: opts.system, where: 'system' },
      { text: opts.user, where: 'user' },
    ],
    { workflow: opts.workflow, userMessage: WORKFLOW_USER_MESSAGE[opts.workflow] }
  );
}