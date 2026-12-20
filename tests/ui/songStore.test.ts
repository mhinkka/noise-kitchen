// Saving the song, reading it back, and taking over a rack saved by a version from before there were songs.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { makeModule } from '../../src/core/patch';
import { addTrack, mixTrack, songFromPatch, trackName } from '../../src/core/song';
import { SongStore } from '../../src/ui/songStore';
import { voicePatch } from '../fixtures';

const SONG = 'modsynth.song.v1', RACK = 'modsynth.patch.v1', NAME = 'modsynth.name.v1';
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => void store.set(k, String(v)), removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
});

/** A song of two tracks, the second turned down. */
function song() {
  const s = addTrack(songFromPatch({ ...voicePatch(), name: 'A' }), { ...voicePatch(), name: 'B' });
  return mixTrack(s, s.tracks[1].id, { vol: 0.5, mute: true });
}

describe('SongStore', () => {
  it('brings back the song it saved', () => {
    const s = song(), a = new SongStore();
    a.changed(s);
    a.flush();
    expect(new SongStore().load()).toEqual(s);
  });

  it('saves a moment after the last of several changes', () => {
    vi.useFakeTimers();
    try {
      const s = song(), a = new SongStore();
      a.changed(songFromPatch(voicePatch()));
      vi.advanceTimersByTime(200);
      a.changed(s);
      vi.advanceTimersByTime(300);
      expect(store.has(SONG)).toBe(false);
      vi.advanceTimersByTime(200);
      expect(new SongStore().load()).toEqual(s);
    } finally { vi.useRealTimers(); }
  });

  it('tells once when the browser stops storing the song, and when it does again', () => {
    const told: boolean[] = [], a = new SongStore(kept => told.push(kept)), { setItem } = localStorage;
    a.changed(song());
    a.flush();
    localStorage.setItem = () => { throw new Error('full'); };
    a.flush();
    a.flush();
    localStorage.setItem = setItem;
    a.flush();
    expect(told).toEqual([false, true]);
  });

  it('makes the rack of an older version the only track, and leaves the old copy as it was', () => {
    const old = JSON.stringify({ ...voicePatch(), name: 'Mine', desc: 'Old' });
    store.set(RACK, old);
    const a = new SongStore(), s = a.load()!;
    expect(s.tracks.map(t => t.instrument)).toEqual([JSON.parse(old)]);
    a.changed(s);
    a.flush();
    expect(store.get(RACK)).toBe(old);
  });

  it('names a rack saved before names were kept in it', () => {
    store.set(RACK, JSON.stringify(voicePatch()));
    expect(trackName(new SongStore().load()!.tracks[0])).toBe('Basic voice');
    store.set(NAME, 'Older');
    expect(trackName(new SongStore().load()!.tracks[0])).toBe('Older');
  });

  it('goes back to the old rack when the saved song cannot be read, and to nothing without one', () => {
    store.set(SONG, '{"tracks": [');
    expect(new SongStore().load()).toBeNull();
    store.set(RACK, JSON.stringify({ ...voicePatch(), name: 'Mine' }));
    expect(trackName(new SongStore().load()!.tracks[0])).toBe('Mine');
  });

  it('saves the scripts of every track bypassed once one has stalled', () => {
    const rack = { modules: [makeModule('script', 's')], cables: [] }, a = new SongStore();
    a.changed(addTrack(songFromPatch(rack), rack));
    a.bypassScripts();
    expect(new SongStore().load()!.tracks.map(t => t.instrument.modules[0].bypass)).toEqual([true, true]);
  });
});
