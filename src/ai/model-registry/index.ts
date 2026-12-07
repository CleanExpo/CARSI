/**
 * AI Model Registry
 * Central registry for all AI model configurations across the CARSI platform.
 * Load this before performing any AI task to ensure model currency.
 *
 * @see memory.md > Visual Excellence and Model Currency Protocol
 */

export type TaskType =
  | 'reasoning'
  | 'orchestration'
  | 'fast-generation'
  | 'image-generation'
  | 'image-editing'
  | 'high-fidelity-visual'
  | 'embedding'
  | 'local-inference';

export type ModelProvider = 'anthropic' | 'google' | 'ollama' | 'nano-banana';

export type ModelStatus = 'current' | 'review-needed' | 'deprecated' | 'unknown';

export interface ModelConfig {
  id: string;
  provider: ModelProvider;
  taskTypes: TaskType[];
  approvedDefault: boolean;
  status: ModelStatus;
  notes?: string;
  deprecationDate?: string; // ISO date
  replacedBy?: string;
}

/**
 * The date this registry was last checked against the vendors' current model
 * line-ups. `scripts/check-model-currency.mjs` fails CI once this is more than
 * 90 days old, which is what stops the list going quietly stale — no offline
 * check can know that a new model shipped, so this forces a human to look.
 *
 * Bump it ONLY after actually re-reading the vendor model list, never to clear
 * a red build.
 */
export const REGISTRY_REVIEWED = '2026-12-07';

/**
 * Approved model defaults as of 07/12/2026.
 * Update this registry when models are upgraded or deprecated.
 *
 * Review of 07/12/2026 (every vendor page below was fetched that day, none showed a
 * last-updated date; "Active" and dates are quoted from the vendor tables):
 *  - Anthropic: https://platform.claude.com/docs/en/about-claude/models/overview and
 *    https://platform.claude.com/docs/en/about-claude/model-deprecations
 *  - Google: https://ai.google.dev/gemini-api/docs/models, /deprecations and /imagen
 *    (all three redirect to aistudio.google.com/docs/...)
 *  - Ollama: https://ollama.com/library/llama3.1 and /library/llama3.1/tags
 * A newer vendor model is recorded below as NOT approved. Promoting one to an approved
 * default is a CARSI decision, not something a currency review does.
 */
export const APPROVED_MODELS: ModelConfig[] = [
  {
    id: 'claude-sonnet-4-6',
    provider: 'anthropic',
    taskTypes: ['reasoning'],
    approvedDefault: false,
    status: 'review-needed',
    notes:
      'IN USE by the direct admin course optimiser, not an approved default. ' +
      'Anthropic lists this API model as Active on 2026-12-07 (it said the same on ' +
      '2026-09-30), with retirement not sooner than 2027-02-17: ' +
      'https://platform.claude.com/docs/en/about-claude/model-deprecations. ' +
      'Recorded to expose routing drift without silently changing model behaviour ' +
      'or treating provider availability as CARSI approval. Review the optimiser ' +
      'against the approved reasoning route before promoting it.',
  },
  {
    id: 'claude-sonnet-5',
    provider: 'anthropic',
    taskTypes: ['reasoning', 'orchestration'],
    approvedDefault: true,
    status: 'current',
    notes:
      'Primary reasoning and orchestration model. Anthropic lists it Active on ' +
      '2026-12-07, retirement not sooner than 2027-06-30. A newer Sonnet, ' +
      'claude-sonnet-5-5, is listed (recorded below, not approved).',
  },
  {
    id: 'claude-sonnet-5-5',
    provider: 'anthropic',
    taskTypes: ['reasoning', 'orchestration'],
    approvedDefault: false,
    status: 'review-needed',
    notes:
      'Listed by Anthropic on 2026-12-07 as the latest Sonnet ("best combination of ' +
      'speed and intelligence"), retirement not sooner than 2027-09-28. Recorded, not ' +
      'approved: CARSI has not chosen to move off claude-sonnet-5. Thinking is adaptive ' +
      'and the vendor reports it cannot be turned off, so check cost and latency before promoting.',
  },
  {
    id: 'claude-opus-5',
    provider: 'anthropic',
    taskTypes: ['reasoning'],
    approvedDefault: true,
    status: 'current',
    notes:
      'High-capability complex tasks only — higher cost. Supersedes the previous ' +
      'Opus 4.8 default at the same per-token price. Thinking is on by default ' +
      '(adaptive), so omitting the `thinking` parameter now reasons rather than ' +
      'answering flat. Do not send `budget_tokens` — it is rejected on this model; ' +
      'tune spend with output_config.effort instead. Anthropic lists it Active on ' +
      '2026-12-07, retirement not sooner than 2027-07-24; a newer Opus, ' +
      'claude-opus-5-5, is listed (recorded below, not approved).',
  },
  {
    id: 'claude-opus-5-5',
    provider: 'anthropic',
    taskTypes: ['reasoning'],
    approvedDefault: false,
    status: 'review-needed',
    notes:
      'Listed by Anthropic on 2026-12-07 as the latest Opus ("long-running agentic ' +
      'coding and knowledge work"), retirement not sooner than 2027-09-22; thinking is ' +
      'adaptive and always on. Recorded, not approved: CARSI has not chosen to move off ' +
      'claude-opus-5. Check cost before promoting.',
  },
  {
    id: 'claude-haiku-4-5-20251001',
    provider: 'anthropic',
    taskTypes: ['fast-generation'],
    approvedDefault: true,
    status: 'current',
    notes:
      'Fast generation, drafts, simple tasks. Anthropic lists it Active on 2026-12-07 ' +
      'with a tentative retirement floor of 2026-10-15 that has passed; the vendor page ' +
      'sets no firm retirement date, so it is not deprecated, but watch the ' +
      'deprecations page. A newer Haiku, claude-haiku-5-5, is listed (recorded below, ' +
      'not approved).',
  },
  {
    id: 'claude-haiku-5-5',
    provider: 'anthropic',
    taskTypes: ['fast-generation'],
    approvedDefault: false,
    status: 'review-needed',
    notes:
      'Listed by Anthropic on 2026-12-07 as the latest Haiku ("high-volume, ' +
      'latency-sensitive tasks"), retirement not sooner than 2027-10-07. Recorded, not ' +
      'approved: CARSI has not chosen to move off claude-haiku-4-5-20251001.',
  },
  {
    id: 'gemini-2.5-flash-image',
    provider: 'google',
    taskTypes: ['image-generation', 'image-editing'],
    approvedDefault: true,
    status: 'current',
    deprecationDate: '2027-03-15',
    replacedBy: 'gemini-3.1-flash-lite-image',
    notes:
      'Fast image generation and editing. Google lists it as an active Nano Banana ' +
      'model on 2026-12-07 with an earliest-possible shutdown of 2027-03-15 and ' +
      'gemini-3.1-flash-lite-image as the replacement on the deprecations page (the ' +
      'Imagen page names gemini-3.1-flash-image; the two pages disagree). Plan the move ' +
      'before March 2027. deprecationDate here is that shutdown date, not a deprecation.',
  },
  {
    id: 'imagen-4',
    provider: 'google',
    taskTypes: ['high-fidelity-visual'],
    approvedDefault: false,
    status: 'review-needed',
    deprecationDate: '2026-08-17',
    replacedBy: 'gemini-nano-banana-2.1',
    notes:
      'SHUT DOWN BY GOOGLE. Google lists Imagen 4 as shut down on 2026-12-07 (the ' +
      'deprecations page gives 2026-08-17 for imagen-4.0-generate-001, ' +
      'imagen-4.0-ultra-generate-001 and imagen-4.0-fast-generate-001; replacement ' +
      'gemini-nano-banana-2.1) and the Imagen page says "Imagen models are shut ' +
      'down. Use Nano Banana for image generation", through generate_content instead ' +
      'of generate_images. IN USE: src/ai/graphics/routing-policy.ts still routes ' +
      'high-fidelity requests to imagen-4. Recorded as review-needed rather than ' +
      'deprecated only because the drift guard would then fail on that code; the owner ' +
      'of the graphics route must migrate it. Not an approved default.',
  },
  {
    id: 'gemini-2.0-flash-exp',
    provider: 'google',
    taskTypes: ['fast-generation'],
    approvedDefault: false,
    status: 'review-needed',
    notes:
      'IN USE but never approved — packages/shared/src/types/models.ts wires it as ' +
      'the Google default. Recorded here rather than silently blessed: it is an ' +
      '"-exp" preview id, which vendors withdraw without notice. Someone must pick a ' +
      'supported Google model or drop the path. Surfaced 06/09/2026 by ' +
      'scripts/check-model-currency.mjs on its first real run. On 2026-12-07 this id ' +
      'is not listed on any Google model or deprecation page; its sibling ' +
      'gemini-2.0-flash is listed as shut down (2026-06-01), so assume it is gone. ' +
      'Google now recommends gemini-4-hydrogen as the default and gemini-3.5-flash-lite ' +
      'as the fastest, lowest-cost stable model.',
  },
  {
    id: 'llama3.1:8b',
    provider: 'ollama',
    taskTypes: ['local-inference', 'fast-generation'],
    approvedDefault: true,
    status: 'current',
    notes:
      'Local inference via Ollama — no API key required. Still listed on the Ollama ' +
      'library on 2026-12-07 (8b, 4.9 GB, 128K context, last updated about two years ' +
      'ago, no deprecation notice). Newer open models are listed (gemma4, qwen3.5); ' +
      'none is approved.',
  },
];

/**
 * Get the approved model for a given task type.
 */
export function getApprovedModel(taskType: TaskType): ModelConfig | undefined {
  return APPROVED_MODELS.find(
    (m) => m.taskTypes.includes(taskType) && m.approvedDefault && m.status === 'current'
  );
}

/**
 * Check if a model ID is approved and current.
 */
export function isModelCurrent(modelId: string): ModelStatus {
  const model = APPROVED_MODELS.find((m) => m.id === modelId);
  if (!model) return 'unknown';
  return model.status;
}

/**
 * Get all approved models for a given provider.
 */
export function getModelsByProvider(provider: ModelProvider): ModelConfig[] {
  return APPROVED_MODELS.filter((m) => m.provider === provider && m.approvedDefault);
}
