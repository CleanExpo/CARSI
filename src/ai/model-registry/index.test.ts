import { describe, expect, it } from 'vitest';
import { APPROVED_MODELS, getApprovedModel, getModelsByProvider, isModelCurrent } from './index';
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

  it('keeps the existing approved reasoning route and excludes the optimiser fallback', () => {
    const fallback = resolveAnthropicConfig({}).model;
    expect(getApprovedModel('reasoning')?.id).toBe('claude-sonnet-5');
    expect(getModelsByProvider('anthropic').some((entry) => entry.id === fallback)).toBe(false);
  });
});

describe('vendor review of 07/12/2026', () => {
  it('never approves a model the vendor has shut down, and names its replacement', () => {
    const imagen = APPROVED_MODELS.find((entry) => entry.id === 'imagen-4');
    expect(imagen).toMatchObject({ approvedDefault: false, deprecationDate: '2026-08-17' });
    expect(imagen?.replacedBy).toBe('gemini-nano-banana-2.1');
    expect(getApprovedModel('high-fidelity-visual')).toBeUndefined();
  });

  it('records the newer vendor models without approving them', () => {
    for (const id of ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']) {
      const entry = APPROVED_MODELS.find((m) => m.id === id);
      expect(entry, id).toMatchObject({ approvedDefault: false, status: 'review-needed' });
    }
    expect(getApprovedModel('reasoning')?.id).toBe('claude-sonnet-5');
  });
});
