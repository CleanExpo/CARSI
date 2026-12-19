# GP-536 — IICRC AI Use Policy: CARSI governance

**Linear:** [GP-536](https://linear.app/unite-group/issue/GP-536/complianceurgent-iicrc-published-an-ai-use-policy-in-march-2026-that)

**Authoritative policy (human review):** [IICRC Standards AI Use Policy (PDF)](https://iicrc.org/wp-content/uploads/2026/03/IICRC-Standards_AI-Use-Policy.pdf) — last-modified header **2026-03-09** (verified by HTTP HEAD, 2026-12-01).

**Engineering readiness:** not legal certification. Founder/legal confirm interpretations marked *decision required*.

## Policy scope (engineering summary)

| Policy theme | Engineering reading | CARSI relevance |
|--------------|---------------------|-----------------|
| **A — IICRC standards IP in AI** | Do not enter IICRC Standards or related IP into AI tools; no AI derivatives of published or draft standards; restrictions on use via the standards subscription store | All outbound model calls must fail closed when user or admin content looks like reproduced standard body text |
| **B — Standards development** | Generative AI limits for Consensus Body / draft standards | **Out of product scope** unless CARSI participates in IICRC standard drafting (founder-controlled) |
| **C — Reviewers / Consensus Body** | Separate obligations for reviewers | **People process**, not CARSI SaaS unless staff act in that role (*decision required*) |
| **D — Licence / enforcement** | Suspension of access, legal action | Reinforces server-side enforcement over disclaimers |

**Not prohibited:** General industry education, CARSI-authored training, coaching grounded in coach-owned corpus, recommendations without standard text, admin tooling on CARSI-owned outlines.

## Requirements matrix

| Requirement | Policy basis | CARSI impact | Control implemented | Verification |
|-------------|--------------|--------------|---------------------|--------------|
| Block IICRC standard text from external AI | A | Course builder, optimiser, Margot, coaching briefs, review drafts | `src/lib/ai-governance/*` + provider guards in `openrouter/client.ts`, `anthropic-client.ts`, `frontdesk/stream.ts` | `src/lib/ai-governance/eligibility.test.ts`, `standards-excerpt.test.ts` |
| Pre-generation guard (admin builder) | A | GP-129 course builder | `assertNoStandardText` (pre-call) + client guard | `ai-course-builder-guard.test.ts` |
| Post-generation excerpt scan | A | Builder + optimiser output | Existing `scanManyForStandardExcerpts` | Course builder / optimise tests |
| Ask my coach — no model | Risk reduction | GP-630 | Deterministic corpus quotes only | `ask-my-coach.ts`, `coach-corpus.ts` |
| Coach corpus ingest guard | A | GP-631 | `scanTextForStandardExcerpt` at ingest | Coach corpus tests |
| Margot — no lesson bodies in prompts | Risk reduction | Public chat | `getAssistantPageFocusContext` omits lesson HTML by design | Code review + this spec |
| Contact reply — no verbatim / excerpt | A | Phase 2 contact reply | `no-verbatim-guard` + excerpt scan | contact-reply tests |
| Licence copy / CEC claims | Business | Marketing, courses | `check:iicrc-compliance` CI | CI |
| No embeddings / RAG over IICRC standards in CARSI | A | N/A today | **No vector store of standard text in repo paths reviewed** | Inventory below |
| RestoreAssist legacy RAG | *decision required* | Separate product | Documented in `docs/specs/2026-07-09-iicrc-compliance-completion.md` R7 | Founder/legal |

## AI feature inventory (data flows)

| Feature | Model path | What enters the model | Stored / embedded? | Governance |
|---------|------------|-------------------------|--------------------|------------|
| **Margot public chat** | OpenRouter (+ optional front-desk stream) | User message, history, system catalogue + knowledge base + page focus (no lesson body) | Conversation store (user/assistant turns) | Central eligibility + rate limits |
| **AI course builder (admin)** | OpenRouter | Outline + system rules | Draft in admin flow | Pre `assertNoStandardText` + client guard + post scan |
| **Course content optimiser (admin/cron)** | Anthropic direct | Plain-text course modules | Draft meta in DB | Pre `assertNoStandardText` + `anthropicComplete` guard |
| **Review reply draft** | OpenRouter | Review text + course title | None (ephemeral) | Client guard |
| **Coaching onboarding brief** | OpenRouter | Onboarding snapshot fields | Brief JSON on member | Client guard; fallback if model fails |
| **Coaching monthly review** | OpenRouter | Aggregated member metrics | Review record | Client guard |
| **Ask my coach** | **None** | N/A | Corpus in Postgres | Deterministic search/quote |
| **Coach corpus upload** | **None** | N/A | Postgres | Excerpt scan at ingest |
| **Contact reply composer** | **None** (human draft) | N/A | Provenance record | Excerpt + verbatim guards |
| **Thumbnail generator (script)** | OpenAI images | Prompt brief only | Cloudinary | Ops script; not learner-facing |
| **ElevenLabs / TTS** | ElevenLabs | Reply text (Margot) | None | No standard-text path by design |

**Not found in CARSI `main` (this audit):** Pinecone/pgvector RAG, embedding pipelines over course PDFs, BYOK learner uploads to LLMs.

## Source classification model

| Class | Examples | AI eligible? |
|-------|----------|------------|
| `carsi_authored` | Lesson drafts, coach SOPs, marketing | Yes, after excerpt scan |
| `general_industry` | Margot knowledge base (nominative standard names) | Yes |
| `third_party_licensed` | RIA/other manuals | **No** unless written permission (DECISIONS #25) |
| `iicrc_standards_ip_risk` | Pasted S-standard sections, subscription store dumps | **No** |
| `unknown` | Unclassified uploads | Treat as ineligible until classified |

## Enforcement architecture

```
User / admin text
  → assessAiPayload()  [standards-excerpt + subscription-store heuristic]
  → assert on OpenRouterClient.chat / anthropicComplete / frontdesk stream
  → AiProcessingBlockedError → 422 (Margot) or thrown to caller (admin)
```

**Operational flags:** None required for P0; guards are always on in code paths above.

## User-facing messaging

- Margot: `AI_BLOCKED_MARGOT_MESSAGE` (`src/lib/ai-governance/messages.ts`)
- Admin/builder: `AI_BLOCKED_USER_MESSAGE`

## Human / legal decisions still open

1. Whether any course `description` fields in DB contain excerpt-scale standard text (founder spot-check; Margot page focus includes truncated description).
2. RestoreAssist standards RAG (separate product) — legal review per `2026-07-09-iicrc-compliance-completion.md`.
3. Whether CARSI staff acting as IICRC Consensus Body members need a separate written process (policy section C).
4. Written confirmation from IICRC/helpdesk on CEC renewal packs (parallel track, not GP-536 code).

## Verification commands

```bash
node scripts/check-ai-provider-guard-coverage.mjs
npx vitest run --config config/vitest.config.ts src/lib/ai-governance src/lib/course-kit/standards-excerpt.test.ts src/lib/course-kit/ai-course-builder-guard.test.ts src/lib/openrouter/client.test.ts
npm run type-check
```

## Phase 2 QA hardening (engineering)

- **Split-turn bypass:** Margot workflows scan concatenated `user` turns before provider calls (`chat-history.ts`).
- **Stream fallback:** Margot no longer maps blocked payloads to generic “try again” on network fallback.
- **Admin builder:** `AiProcessingBlockedError` surfaces as HTTP 422 with user copy, not 502.
- **Audit log:** `logAiProcessingBlocked` records workflow/code/where only (no bodies).

Manual: Margot — paste synthetic clause-dense test message (test fixture pattern only, not real standard text) → expect 422 or blocked stream message.

## Related docs

- `docs/agents/CLAUDE.md` — IICRC standards IP + AI use (MUST)
- `docs/governance/DECISIONS.md` — #25 standards as AI input
- `data/seed/source-registry.json` — `iicrcStandardText` policy string
- `docs/iicrc-compliance.md` — CEC provider compliance (distinct from AI policy)