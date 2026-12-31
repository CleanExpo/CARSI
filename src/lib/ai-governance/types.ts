/**
 * GP-536 — CARSI AI governance types.
 * Source classification and workflow labels for provider transmission decisions.
 */

/** Who supplied the text being assessed (provenance, not legal ownership). */
export type AiContentSourceClass =
  | 'carsi_authored'
  | 'general_industry'
  | 'third_party_licensed'
  | 'iicrc_standards_ip_risk'
  | 'unknown';

/** Known server-side paths that may call an external model. */
export type AiWorkflowId =
  | 'margot_public_chat'
  | 'margot_frontdesk_stream'
  | 'course_builder'
  | 'course_optimizer'
  | 'coaching_onboarding_brief'
  | 'coaching_monthly_review'
  | 'review_reply_draft'
  | 'unspecified';

export type AiTextField = {
  text: string;
  /** Locator for logs/tests (e.g. user_message, system, course_outline). */
  where?: string;
  sourceClass?: AiContentSourceClass;
  /** 'system' marks CARSI's own instructions to the model. */
  role?: 'system' | 'user' | 'assistant';
};

export type AiEligibilityVerdict =
  | { eligible: true }
  | {
      eligible: false;
      code: 'iicrc_standard_excerpt' | 'standards_subscription_paste' | 'unknown_restricted';
      reason: string;
      where?: string;
    };