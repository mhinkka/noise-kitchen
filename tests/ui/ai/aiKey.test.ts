import { afterEach, describe, expect, it, vi } from 'vitest';
import { modelFrom } from '../../../src/core/ai/models';
import { AiKeyStore, looksLikeKey, type KeyCheck } from '../../../src/ui/ai/aiKey';

const KEY = 'sk-ant-api03-' + 'x'.repeat(40);
const accepts = (...ids: string[]) => vi.fn(async (): Promise<KeyCheck> => ({ ok: true, models: ids.map(id => modelFrom({ id })) }));

/** A localStorage that records what is written to it. */
function watchedStorage() {
  const kept = new Map<string, string>();
  globalThis.localStorage = {
    getItem: k => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, String(v)); }, removeItem: k => { kept.delete(k); },
    clear: () => kept.clear(), key: i => [...kept.keys()][i] ?? null, get length() { return kept.size; },
  } as Storage;
  return kept;
}

afterEach(() => { delete (globalThis as { localStorage?: Storage }).localStorage; });

describe('the Claude key', () => {
  it('is off, and asks nothing of the API, until a key is given', () => {
    const check = accepts(), store = new AiKeyStore(check);
    expect(store.on).toBe(false);
    expect(store.key()).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });
  it('refuses something that is not a key without sending it anywhere', async () => {
    const check = accepts(), store = new AiKeyStore(check);
    expect(await store.give('my password')).toBe(false);
    expect(check).not.toHaveBeenCalled();
    expect(store.state).toMatchObject({ status: 'none', problem: expect.stringMatching(/sk-ant-/) });
    expect(looksLikeKey(` ${KEY} `)).toBe(true);
  });
  it('turns on with a key Claude accepts, and keeps the models it may use', async () => {
    const store = new AiKeyStore(accepts('claude-haiku-5-5')), seen: string[] = [];
    store.subscribe(() => seen.push(store.state.status));
    expect(await store.give(` ${KEY}\n`)).toBe(true);
    expect(seen).toEqual(['checking', 'ready']);
    expect(store.key()).toBe(KEY);
    expect(store.state).toEqual({ status: 'ready', models: [modelFrom({ id: 'claude-haiku-5-5' })] });
  });
  it('says plainly why a key is refused', async () => {
    const store = new AiKeyStore(async () => ({ ok: false, failure: { status: 401, type: 'authentication_error' } }));
    expect(await store.give(KEY)).toBe(false);
    expect(store.key()).toBeNull();
    expect(store.state).toMatchObject({ status: 'none', problem: expect.stringMatching(/does not accept this key/) });
  });
  it('treats a check that throws as no connection', async () => {
    const store = new AiKeyStore(async () => { throw new Error('network'); });
    expect(await store.give(KEY)).toBe(false);
    expect(store.state).toMatchObject({ problem: expect.stringMatching(/could not be reached/) });
  });
  it('forgets the key at once, and ignores a check still running', async () => {
    let answer!: (c: KeyCheck) => void;
    const store = new AiKeyStore(() => new Promise(r => { answer = r; }));
    const given = store.give(KEY);
    store.forget();
    answer({ ok: true, models: [] });
    expect(await given).toBe(false);
    expect(store.on).toBe(false);
    expect(store.key()).toBeNull();
  });
  it('never writes the key to storage, nor shows it when the store is logged', async () => {
    const kept = watchedStorage(), store = new AiKeyStore(accepts());
    await store.give(KEY);
    expect(kept.size).toBe(0);
    expect(JSON.stringify(store)).not.toContain(KEY);
    expect(JSON.stringify(store.state)).not.toContain(KEY);
  });
  it('is forgotten by a reload: a new store starts without it', async () => {
    await new AiKeyStore(accepts()).give(KEY);
    expect(new AiKeyStore(accepts()).key()).toBeNull();
  });
});
