// Where the original of a track's instrument is looked for.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { freshIds } from '../../src/core/patch';
import { songFromPatch } from '../../src/core/song';
import { renameSong } from '../../src/core/songShare';
import { asChosen, withInfo } from '../../src/core/instrumentInfo';
import { PRESETS } from '../../src/presets';
import { instrumentStore } from '../../src/ui/library';
import { backToOriginal, Originals } from '../../src/ui/originals';
import { savedSongs } from '../../src/ui/songLibrary';
import { voicePatch } from '../fixtures';

beforeEach(() => {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
});

const song = (name: string, cutoff = 800) => renameSong(songFromPatch(withInfo({
  ...voicePatch(), modules: voicePatch().modules.map(m => (m.id === 'vcf' ? { ...m, params: { ...m.params, cutoff } } : m)),
}, { name })), 'Dawn');
const find = (s: ReturnType<typeof song>) => new Originals().of(s, s.tracks[0]);
const cutoff = (o: ReturnType<typeof find>) => o?.patch.modules.find(m => m.type === 'vcf')?.params.cutoff;

describe('the original of an instrument', () => {
  it('is what was saved last: the song’s copy, or the instrument by itself', () => {
    vi.useFakeTimers();
    try {
      const s = song('My voice', 95);
      expect(find(s)).toBeUndefined();
      vi.setSystemTime(1000);
      instrumentStore.save('My voice', song('My voice', 300).tracks[0].instrument);
      expect([cutoff(find(s)), find(s)?.ofSong]).toEqual([300, false]);
      vi.setSystemTime(2000);
      savedSongs.save('Dawn', song('My voice', 500));
      expect([cutoff(find(s)), find(s)?.ofSong]).toEqual([500, true]);
      vi.setSystemTime(3000);
      instrumentStore.save('My voice', song('My voice', 700).tracks[0].instrument);
      expect(cutoff(find(s))).toBe(700);
    } finally { vi.useRealTimers(); }
  });

  it('is a built-in one of its name, put back under its name with new ids', () => {
    const p = PRESETS.find(x => x.name === 'Synth violin')!, now = freshIds(asChosen(p.patch, p.name, p));
    const s = songFromPatch(now), o = new Originals().of(s, s.tracks[0])!, back = backToOriginal(now, o);
    expect([back.name, back.category, back.gm]).toEqual([p.name, p.category, p.gm]);
    expect(back.modules.map(m => m.params)).toEqual(p.patch.modules.map(m => m.params));
    expect(back.modules.some(m => p.patch.modules.some(x => x.id === m.id))).toBe(false);
  });

  it('is never a built-in one for the user’s own of its name, nor the other way round', () => {
    const p = PRESETS.find(x => x.name === 'Basic voice')!, mine = asChosen(song(p.name, 95).tracks[0].instrument, p.name);
    const own = songFromPatch(mine), builtin = songFromPatch(asChosen(p.patch, p.name, p));
    expect(find(own)).toBeUndefined();
    instrumentStore.save(p.name, song(p.name, 300).tracks[0].instrument);
    expect(cutoff(find(own))).toBe(300);
    expect(cutoff(find(builtin))).toBe(p.patch.modules.find(m => m.type === 'vcf')!.params.cutoff);
  });
});
