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

export type ModelProvider = 'anthropic' | 'google' | 'ollama' | 'nano-banana' | 'openai-codex';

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
// Evidence for the 06/12/2026 review (the Codex image route, gemini-3.6-flash, imagen-4 and
// gemini-2.5-flash-image removed): docs/model-registry-reviews/2026-12-06.md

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
    id: 'openai-codex-image-tool',
    provider: 'openai-codex',
    taskTypes: ['image-generation', 'image-editing', 'high-fidelity-visual'],
    approvedDefault: true,
    status: 'current',
    notes:
      'OpenAI image tool run through the official Codex CLI (`codex exec`) signed in with ' +
      'ChatGPT; no API credits. This is a tool route, NOT a model id: Codex does not report ' +
      'which image model it used. Proven 06/12/2026 on DR4 with codex-cli 0.165.0 (one ' +
      '1586x992 PNG, 2,256,860 bytes). Runs only on a signed-in machine (DR4 or the Mini), ' +
      'never in CI. Replaces imagen-4 (shut down by Google 2026-08-17) and ' +
      'gemini-2.5-flash-image (shutdown 2027-03-15), which no code called. Evidence: ' +
      'docs/model-registry-reviews/2026-12-06.md.',
  },
  {
    id: 'gemini-3.6-flash',
    provider: 'google',
    taskTypes: ['fast-generation'],
    approvedDefault: true,
    status: 'current',
    notes:
      'Fast text generation via Google. Approved 06/12/2026 to replace ' +
      'gemini-2.0-flash-exp, which Google no longer lists (its gemini-2.0-flash family ' +
      'shut down 2026-06-01, successor named gemini-3.6-flash). Wired as the Google ' +
      'default in packages/shared/src/types/models.ts. Evidence: ' +
      'docs/model-registry-reviews/2026-12-06.md. The 07/12/2026 review of the same Google ' +
      'pages found gemini-2.0-flash-exp still unlisted and noted that Google now recommends ' +
      'gemini-4-hydrogen as the default and gemini-3.5-flash-lite as the fastest, lowest-cost ' +
      'stable model; moving off gemini-3.6-flash is a CARSI decision, not part of a review.',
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
