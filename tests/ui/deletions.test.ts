// Deleting what is saved, and undoing it.
import { beforeEach, describe, expect, it } from 'vitest';
import { makeSub } from '../../src/core/subpatch';
import { deleteSaved, onDeletion, type Deletion } from '../../src/ui/deletions';
import { instrumentStore } from '../../src/ui/library';
import { freeName } from '../../src/ui/savedStore';
import { readSubs, savedSubs, saveSub } from '../../src/ui/subLibrary';
import { voicePatch } from '../fixtures';

let store: Map<string, string>, full: boolean, done: Deletion[];
beforeEach(() => {
  store = new Map();
  full = false;
  done = [];
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); store.set(k, String(v)); }, removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
  onDeletion(d => done.push(d));
});
const names = () => instrumentStore.read().map(x => x.name);

describe('deleting what is saved', () => {
  it('puts it back in its place, as it was, and deletes it again', () => {
    for (const n of ['A', 'B', 'C']) instrumentStore.save(n, { ...voicePatch(), desc: n });
    const before = instrumentStore.read();
    expect(deleteSaved(instrumentStore, 'B')).toBe(true);
    expect(names()).toEqual(['C', 'A']);
    expect(done[0].undo()).toBe(true);
    expect(instrumentStore.read()).toEqual(before);
    done[0].redo();
    expect(names()).toEqual(['C', 'A']);
    done[0].undo();
    expect(names()).toEqual(['C', 'B', 'A']);
  });

  it('never writes over something saved under the same name since', () => {
    instrumentStore.save('Pad', { ...voicePatch(), desc: 'old' });
    deleteSaved(instrumentStore, 'Pad');
    instrumentStore.save('pad', { ...voicePatch(), desc: 'new' });
    done[0].undo();
    expect(instrumentStore.read().map(x => [x.name, x.value.desc])).toEqual([['Pad (2)', 'old'], ['pad', 'new']]);
    done[0].redo();
    expect(names()).toEqual(['pad']);
  });

  it('can be undone later when there is no room now', () => {
    instrumentStore.save('Pad', voicePatch());
    deleteSaved(instrumentStore, 'Pad');
    full = true;
    expect(done[0].undo()).toBe(false);
    full = false;
    expect(done[0].undo()).toBe(true);
    expect(names()).toEqual(['Pad']);
  });

  it('is no step when nothing was deleted', () => {
    expect(deleteSaved(instrumentStore, 'none')).toBe(false);
    instrumentStore.save('Pad', voicePatch());
    full = true;
    expect(deleteSaved(instrumentStore, 'Pad')).toBe(false);
    expect(done).toEqual([]);
  });

  it('works for sub-patches', () => {
    const amp = makeSub(voicePatch(), ['vcf', 'env', 'vca'], 'AMP', 'amp').modules.find(m => m.type === 'sub')!;
    saveSub(amp);
    const before = readSubs();
    deleteSaved(savedSubs, 'AMP');
    expect(readSubs()).toEqual([]);
    done[0].undo();
    expect(readSubs()).toEqual(before);
  });

  it('finds a free name within the length allowed', () => {
    expect(freeName('Pad', ['Bass'], 60)).toBe('Pad');
    expect(freeName('Pad', ['PAD', 'Pad (2)'], 60)).toBe('Pad (3)');
    expect(freeName('ABCDEFGH', ['ABCDEFGH'], 8)).toBe('ABCD (2)');
  });
});
