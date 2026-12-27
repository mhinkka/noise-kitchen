import { describe, expect, it } from 'vitest';
import { CLAUDE_MODELS, DEFAULT_EFFORT, DEFAULT_MODEL, effortOf, keepsData, modelFrom, modelGroups, modelIdOf, offeredModels, usableModel } from '../../../src/core/ai/models';

const list = (...ids: string[]) => ids.map(id => modelFrom({ id }));
const ids = (ms: readonly { id: string }[]) => ms.map(m => m.id);
const yes = { supported: true }, no = { supported: false };

describe('Claude models', () => {
  it('uses Claude Opus 5.6 at medium effort by default', () => {
    expect(DEFAULT_MODEL).toBe('claude-opus-5-6');
    expect(DEFAULT_EFFORT).toBe('medium');
  });
  it('keeps any model chosen, and falls back to the default for what is none', () => {
    expect(modelIdOf('claude-opus-4-8')).toBe('claude-opus-4-8');
    for (const x of ['gpt', 'claude-<b>', undefined, 7]) expect(modelIdOf(x)).toBe(DEFAULT_MODEL);
    expect(effortOf('high')).toBe('high');
    expect(effortOf('max')).toBe(DEFAULT_EFFORT);
  });
  it('offers all that the account lists, or the newest known when that says nothing', () => {
    expect(ids(offeredModels(list('claude-opus-6', 'claude-opus-4-8')))).toEqual(['claude-opus-6', 'claude-opus-4-8']);
    expect(offeredModels(null)).toBe(CLAUDE_MODELS);
    expect(offeredModels([])).toBe(CLAUDE_MODELS);
  });
  it('puts the newest of each line first', () => {
    const { newest, older } = modelGroups(list('claude-fable-5-2', 'claude-opus-5-6', 'claude-sonnet-5-6', 'claude-opus-5-5', 'claude-haiku-4-5-20251001', 'claude-new-1'));
    expect(ids(newest)).toEqual(['claude-fable-5-2', 'claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-4-5-20251001']);
    expect(ids(older)).toEqual(['claude-opus-5-5', 'claude-new-1']);
  });
  it('uses the chosen model, else the newest of its line, and never a dearer line by itself', () => {
    const offered = list('claude-fable-5-2', 'claude-sonnet-5-6', 'claude-haiku-4-5-20251001');
    expect(usableModel('claude-haiku-4-5', offered).id).toBe('claude-haiku-4-5-20251001');
    expect(usableModel('claude-sonnet-5-5', offered).id).toBe('claude-sonnet-5-6');
    expect(usableModel('claude-opus-5-6', offered).id).toBe('claude-sonnet-5-6');
    expect(usableModel('claude-opus-5-6', list('claude-fable-5-2')).id).toBe('claude-fable-5-2');
  });
  it('goes by what the API tells of a model, and by its version for the rest', () => {
    const told = modelFrom({
      id: 'claude-opus-4-5-20251101', display_name: 'Claude Opus 4.5', lifecycle: 'deprecated', retires_at: '2027-01-22T00:00:00Z', max_tokens: 64000,
      capabilities: { thinking: { types: { adaptive: no } }, effort: yes, context_management: { compact_20260112: null }, server_tools: { web_search: yes } },
    });
    expect(told).toMatchObject({ name: 'Claude Opus 4.5', line: 'opus', price: null, retires: '2027-01-22T00:00:00Z' });
    expect(told.can).toEqual({ adaptive: false, effort: true, compaction: false, webSearch: 'basic', updates: false, binding: false, fallback: false, maxTokens: 64000 });
    // One newer than all known, at an unknown price
    expect(modelFrom({ id: 'claude-opus-6' })).toMatchObject({ price: null, can: { updates: true, binding: true, fallback: true, webSearch: 'new' } });
    expect(modelFrom({ id: 'claude-haiku-5-5' }).can).toMatchObject({ updates: false, binding: true, fallback: false });
    expect(modelFrom({ id: 'claude-sonnet-5' }).can).toMatchObject({ adaptive: true, updates: false, binding: false, fallback: false });
  });
  it('knows which models need what is sent to be kept', () => {
    expect(list('claude-opus-5-6', 'claude-opus-5-5', 'claude-sonnet-5-6', 'claude-fable-5-2').map(keepsData)).toEqual([true, false, false, true]);
  });
});
