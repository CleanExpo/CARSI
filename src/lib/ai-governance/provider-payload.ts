import type { OpenRouterMessage } from '@/lib/openrouter/client';

import { assessSplitUserTurnExcerpt } from './chat-history';
import type { AiTextField, AiWorkflowId } from './types';
import { AI_BLOCKED_MARGOT_MESSAGE, AI_BLOCKED_USER_MESSAGE } from './messages';
import { assertAiPayloadEligible } from './eligibility';
import { AiProcessingBlockedError } from './errors';
import { logAiProcessingBlocked } from './audit-log';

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
    role: m.role,
  }));
}

const CHAT_WORKFLOWS = new Set<AiWorkflowId>(['margot_public_chat', 'margot_frontdesk_stream']);

export function assertEligibleOpenRouterPayload(
  messages: OpenRouterMessage[],
  workflow: AiWorkflowId
): void {
  assertAiPayloadEligible(openRouterMessagesToFields(messages), {
    workflow,
    userMessage: WORKFLOW_USER_MESSAGE[workflow],
  });

  if (CHAT_WORKFLOWS.has(workflow)) {
    const splitVerdict = assessSplitUserTurnExcerpt(
      messages.map((m) => ({
        role: m.role,
        content: typeof m.content === 'string' ? m.content : '',
      }))
    );
    if (splitVerdict) {
      logAiProcessingBlocked({
        workflow,
        code: splitVerdict.code,
        where: splitVerdict.where,
      });
      throw new AiProcessingBlockedError(
        splitVerdict,
        WORKFLOW_USER_MESSAGE[workflow],
        workflow
      );
    }
  }
}

export function assertEligibleAnthropicPayload(opts: {
  system: string;
  user: string;
  workflow: AiWorkflowId;
}): void {
  assertAiPayloadEligible(
    [
      { text: opts.system, where: 'system', role: 'system' },
      { text: opts.user, where: 'user', role: 'user' },
    ],
    { workflow: opts.workflow, userMessage: WORKFLOW_USER_MESSAGE[opts.workflow] }
  );
}