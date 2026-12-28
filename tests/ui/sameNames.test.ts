// A song or instrument of the user's own with the name of an example: which one is opened, saved, reloaded and marked. See decision 186.
import { beforeEach, describe, expect, it } from 'vitest';
import { asChosen, withInfo } from '../../src/core/instrumentInfo';
import { compactSong, expandSong, freshSong, ownSong, renameSong } from '../../src/core/songShare';
import { sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { builtinOf, presetNamed } from '../../src/presets';
import { exampleNamed, isExample } from '../../src/songs';
import type { MenuEntry } from '../../src/ui/menuLists';
import { instrumentStore, toldInstrument } from '../../src/ui/library';
import { instrumentChoices, instrumentsToChoose } from '../../src/ui/presetMenu';
import { reopened, savedSongs, songFromFile, songNamed, songToFile, unchangedSong, upToDate } from '../../src/ui/songLibrary';
import { songsToChoose } from '../../src/ui/songMenu';
import { voicePatch } from '../fixtures';

beforeEach(() => {
  const store = new Map<string, string>();
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
});

const NAME = 'Slow bells';
const example = () => exampleNamed(NAME)!.make();
/** The user's own song under the name of the example. */
const mine = (bpm = 77): Song => ({ ...renameSong(songFromPatch(voicePatch()), NAME), bpm });
/** A song as an older version kept it. */
const old = (s: Song): Song => { const { example: _, ...rest } = s; return rest; };

describe('a song with the name of an example', () => {
  it('is the user’s own, and an example is one until it is renamed, also when the name is typed back', () => {
    expect([isExample(example()), isExample(mine())]).toEqual([true, false]);
    expect(isExample({ ...example(), bpm: 50 })).toBe(true);
    expect(isExample(renameSong(renameSong(example(), `${NAME} 2`), NAME))).toBe(false);
    expect(isExample(ownSong(example()))).toBe(false);
    expect(isExample({ ...example(), name: 'Gone', example: 'Gone' })).toBe(false);
  });

  it('stays what it is when it is read back, copied, or goes into a file or a link', async () => {
    for (const s of [example(), mine()]) {
      const file = songFromFile(await songToFile(s));
      const copies = [sanitizeSong(JSON.parse(JSON.stringify(s)))!, freshSong(s), expandSong(compactSong(s))!, 'song' in file ? file.song : undefined!];
      expect(copies.map(isExample)).toEqual(copies.map(() => isExample(s)));
    }
  });

  it('goes back to what is saved, and the example to the example', () => {
    expect(unchangedSong(mine())).toBeUndefined();
    savedSongs.save(NAME, mine(66));
    expect(unchangedSong(mine())?.bpm).toBe(66);
    expect(unchangedSong(example())?.bpm).toBe(example().bpm);
    expect(isExample(unchangedSong(example())!)).toBe(true);
  });

  it('is the user’s own once it is saved, also in place of an example', () => {
    savedSongs.save(NAME, example());
    expect(isExample(savedSongs.find(NAME)!.value)).toBe(false);
  });

  it('is opened by an address only if that asks for it', () => {
    expect(songNamed(NAME, true)).toBeUndefined();
    savedSongs.save(NAME, mine());
    expect([songNamed(NAME)!, songNamed(NAME, true)!].map(isExample)).toEqual([true, false]);
  });

  it('is told apart in the menu, where only the one that is open is marked', () => {
    const entries = (now: Song) => songsToChoose(() => {}, now).search().find(NAME).filter((e): e is Exclude<MenuEntry, { kind: 'head' | 'sub' }> => e.kind !== 'head' && e.kind !== 'sub').map(e => [e.badge, !!e.cur]);
    expect(entries(example())).toEqual([[undefined, true]]);
    savedSongs.save(NAME, { ...mine(), category: example().category });
    expect(entries(example())).toEqual([['example', true], ['yours', false]]);
    expect(entries(mine())).toEqual([['example', false], ['yours', true]]);
  });
});

describe('a song from before, which does not say', () => {
  it('is taken for the example when it was open, unless it is the one saved', () => {
    const edited = old({ ...example(), tracks: example().tracks.slice(1) });
    expect([isExample(reopened(edited)), isExample(reopened(old(mine())))]).toEqual([true, true]);
    savedSongs.save(NAME, mine());
    expect([isExample(reopened(edited)), isExample(reopened(old(mine(90)))), isExample(reopened(old(example())))]).toEqual([true, false, true]);
  });

  it('is taken for the example from a file or link only with the same notes', () => {
    expect([isExample(upToDate(old(example()))), isExample(upToDate(old(mine())))]).toEqual([true, false]);
    expect(isExample(upToDate(expandSong(compactSong(old(example())))!))).toBe(true);
    // One that says it is the user's own is left at that
    expect(isExample(upToDate(ownSong(example())))).toBe(false);
  });
});

describe('an instrument with the name of a built-in one', () => {
  const p = presetNamed('Basic voice')!, builtin = () => asChosen(p.patch, p.name, p);

  it('is built in only if it was chosen from those, until it is renamed', () => {
    expect(builtinOf(builtin())).toBe(p);
    for (const own of [asChosen(voicePatch(), p.name), withInfo(withInfo(builtin(), { name: 'x' }), { name: p.name })]) expect(builtinOf(own)).toBeUndefined();
    instrumentStore.save(p.name, builtin());
    expect(builtinOf(instrumentStore.find(p.name)!.value)).toBeUndefined();
  });

  it('from before is the built-in one, unless it is more like the one saved', () => {
    const before = { ...voicePatch(), name: p.name }, copy = { ...p.patch, name: p.name };
    expect(builtinOf(toldInstrument(before))).toBe(p);
    instrumentStore.save(p.name, voicePatch());
    expect([builtinOf(toldInstrument(before)), builtinOf(toldInstrument(copy))]).toEqual([undefined, p]);
    // Those within a song too
    expect(upToDate(songFromPatch(before)).tracks[0].instrument.builtin).toBe(false);
  });

  it('is told apart in the menu', () => {
    instrumentStore.save(p.name, voicePatch());
    const list = instrumentChoices(() => {}, builtin()), all = instrumentsToChoose(list);
    expect(list.filter(c => c.name === p.name).map(c => all.entryOf(c)).map(e => [e.badge, !!e.cur])).toEqual([['built-in', true], ['yours', false]]);
  });
});
