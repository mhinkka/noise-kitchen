// Songs saved in the browser, and song files.
import { beforeEach, describe, expect, it } from 'vitest';
import { addTrack, songFromPatch } from '../../src/core/song';
import { renameSong } from '../../src/core/songShare';
import { EXAMPLE_SONGS } from '../../src/songs';
import { instrumentStore, toFile } from '../../src/ui/library';
import { subscribeSaved } from '../../src/ui/savedChanges';
import { savedSongs, songFromFile, songToFile, unchangedSong } from '../../src/ui/songLibrary';
import { voicePatch } from '../fixtures';

let store: Map<string, string>, full: boolean;
beforeEach(() => {
  store = new Map();
  full = false;
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => { if (full) throw new Error('full'); store.set(k, String(v)); }, removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
});

const song = () => renameSong(addTrack(songFromPatch(voicePatch()), voicePatch()), 'Dawn');

describe('saved songs', () => {
  it('come back as they were, newest first, one for each name', () => {
    const a = song(), b = renameSong(song(), 'Dusk');
    savedSongs.save('Dawn', b);
    savedSongs.save('Dusk', b);
    savedSongs.save(' DAWN ', a);
    expect(savedSongs.read().map(x => x.name)).toEqual(['DAWN', 'Dusk']);
    expect(savedSongs.read()[0].value).toEqual(a);
    savedSongs.takeOut('DAWN');
    expect(savedSongs.read().map(x => x.name)).toEqual(['Dusk']);
  });

  it('are found again for a song with changes, by its name, and only while they are saved', () => {
    const a = song();
    expect(unchangedSong(a)).toBeUndefined();
    savedSongs.save('Dawn', a);
    expect(unchangedSong({ ...a, bpm: 77 })).toEqual(a);
    expect(unchangedSong(renameSong(a, 'dawn'))).toEqual(a);
    expect(unchangedSong(renameSong(a, 'Dusk'))).toBeUndefined();
    expect(unchangedSong(renameSong(a, ''))).toBeUndefined();
    savedSongs.takeOut('Dawn');
    expect(unchangedSong(a)).toBeUndefined();
  });

  it('are not needed for an example song, which is found as it came', () => {
    const example = EXAMPLE_SONGS[0].make(), found = unchangedSong({ ...example, bpm: example.bpm + 5 });
    expect([found?.name, found?.bpm, found?.tracks.length]).toEqual([example.name, example.bpm, example.tracks.length]);
  });

  it('skip damaged entries, and say when there is no room', () => {
    store.set('modsynth.songs.v1', JSON.stringify([null, { name: 'x', song: 5 }, { song: song() }, { name: 'ok', song: song() }]));
    expect(savedSongs.read().map(x => x.name)).toEqual(['ok']);
    store.set('modsynth.songs.v1', '{broken');
    expect(savedSongs.read()).toEqual([]);
    full = true;
    expect(savedSongs.save('Dawn', song())).toBe(false);
  });

  it('tell the panels that show them of every change that was stored', () => {
    let told = 0;
    const stop = subscribeSaved(() => { told++; });
    savedSongs.save('a', song());
    savedSongs.takeOut('a');
    expect(told).toBe(2);
    full = true;
    savedSongs.save('b', song());
    stop();
    full = false;
    savedSongs.save('c', song());
    expect(told).toBe(2);
  });

  it('change together with update', () => {
    savedSongs.save('a', song());
    savedSongs.update(s => renameSong(s, 'Z'));
    expect(savedSongs.read()[0]).toMatchObject({ name: 'a', value: { name: 'Z' } });
  });
});

describe('saved instruments', () => {
  it('are still read from what earlier versions stored', () => {
    store.set('modsynth.library.v1', JSON.stringify([{ name: 'Old', saved: '2024-01-01T00:00:00.000Z', patch: voicePatch() }]));
    expect(instrumentStore.read()).toEqual([{ name: 'Old', saved: '2024-01-01T00:00:00.000Z', value: voicePatch() }]);
    instrumentStore.save('New', voicePatch());
    expect(JSON.parse(store.get('modsynth.library.v1')!).map((x: object) => Object.keys(x).sort())).toEqual([['name', 'patch', 'saved'], ['name', 'patch', 'saved']]);
  });
});

describe('song files', () => {
  it('bring back the song', async () => {
    expect(songFromFile(await songToFile(song()))).toMatchObject({ song: expect.objectContaining({ name: 'Dawn' }) });
    const s = song(), back = songFromFile(await songToFile(s));
    expect('song' in back && back.song).toEqual(s);
  });

  it('say what is wrong with anything else', async () => {
    const error = (text: string) => { const r = songFromFile(text); return 'error' in r ? r.error : ''; };
    expect(error('nonsense')).toMatch(/not a song file/);
    expect(error('null')).toMatch(/not a song file/);
    expect(error(await toFile('Lead', voicePatch()))).toMatch(/an instrument, not a song/);
    expect(error(JSON.stringify({ format: 'noise-kitchen-song', version: 99, song: song() }))).toMatch(/newer version/);
    expect(error(JSON.stringify({ format: 'noise-kitchen-song', version: 1, song: 3 }))).toMatch(/not a song file/);
  });
});
