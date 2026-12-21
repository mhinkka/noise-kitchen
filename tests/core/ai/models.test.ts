import { describe, expect, it } from 'vitest';
import { CLAUDE_MODELS, DEFAULT_EFFORT, DEFAULT_MODEL, effortOf, modelOf, offeredModels, usableModel } from '../../../src/core/ai/models';

describe('Claude models', () => {
  it('uses Claude Opus 5.5 at medium effort by default', () => {
    expect(DEFAULT_MODEL).toBe('claude-opus-5-5');
    expect(DEFAULT_EFFORT).toBe('medium');
  });
  it('falls back to the default for a model or effort no longer offered', () => {
    expect(modelOf('claude-sonnet-5-5').id).toBe('claude-sonnet-5-5');
    expect(modelOf('claude-old-1').id).toBe(DEFAULT_MODEL);
    expect(modelOf(undefined).id).toBe(DEFAULT_MODEL);
    expect(effortOf('high')).toBe('high');
    expect(effortOf('max')).toBe(DEFAULT_EFFORT);
  });
  it('offers only the models the account lists, or all when that says nothing', () => {
    expect(offeredModels(['claude-haiku-5-5', 'claude-other']).map(m => m.id)).toEqual(['claude-haiku-5-5']);
    expect(offeredModels(null)).toHaveLength(CLAUDE_MODELS.length);
    expect(offeredModels(['claude-other'])).toHaveLength(CLAUDE_MODELS.length);
  });
  it('uses the chosen model only when it is offered', () => {
    const offered = offeredModels(['claude-sonnet-5-5', 'claude-haiku-5-5']);
    expect(usableModel('claude-haiku-5-5', offered).id).toBe('claude-haiku-5-5');
    expect(usableModel('claude-opus-5-5', offered).id).toBe('claude-sonnet-5-5');
  });
});
