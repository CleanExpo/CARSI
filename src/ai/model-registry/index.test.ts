import { describe, expect, it } from 'vitest';
import { APPROVED_MODELS, getApprovedModel, getModelsByProvider, isModelCurrent } from './index';
import { VISUAL_ROUTING_POLICY } from '../graphics/routing-policy';
import { resolveAnthropicConfig } from '../../lib/server/anthropic-client';

describe('admin optimiser model inventory', () => {
  it('records the in-use fallback without silently approving it', () => {
    const { model } = resolveAnthropicConfig({});
    const entries = APPROVED_MODELS.filter((entry) => entry.id === model);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      provider: 'anthropic',
      approvedDefault: false,
      status: 'review-needed',
    });
    expect(isModelCurrent(model)).toBe('review-needed');
  });

  it('routes every image task to a registered, current image entry (no dead Imagen routes)', () => {
    for (const route of VISUAL_ROUTING_POLICY) {
      expect(isModelCurrent(route.model)).toBe('current');
    }
    expect(APPROVED_MODELS.some((m) => /imagen/i.test(m.id))).toBe(false);
    expect(getApprovedModel('image-generation')?.provider).toBe('openai-codex');
  });

  it('keeps the existing approved reasoning route and excludes the optimiser fallback', () => {
    const fallback = resolveAnthropicConfig({}).model;
    expect(getApprovedModel('reasoning')?.id).toBe('claude-sonnet-5');
    expect(getModelsByProvider('anthropic').some((entry) => entry.id === fallback)).toBe(false);
  });
});

describe('vendor review of 07/12/2026', () => {
  it('never approves a model the vendor has shut down', () => {
    // Imagen 4 was shut down by Google on 2026-08-17. GP-820 moved every image route to the
    // Codex image tool and removed the Imagen entry, so no Imagen id is recorded or routed.
    expect(APPROVED_MODELS.some((entry) => /imagen/i.test(entry.id))).toBe(false);
    expect(getApprovedModel('high-fidelity-visual')?.id).toBe('openai-codex-image-tool');
  });

  it('records the newer vendor models without approving them', () => {
    for (const id of ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']) {
      const entry = APPROVED_MODELS.find((m) => m.id === id);
      expect(entry, id).toMatchObject({ approvedDefault: false, status: 'review-needed' });
    }
    expect(getApprovedModel('reasoning')?.id).toBe('claude-sonnet-5');
  });
});
