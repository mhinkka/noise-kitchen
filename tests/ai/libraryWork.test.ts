// The assistant's library in the app: saves and deletions, all in the one undo step of its answer.
import { beforeEach, describe, expect, it } from 'vitest';
import { makeModule } from '../../src/core/patch';
import { songFromPatch, type Song } from '../../src/core/song';
import { UndoStack } from '../../src/core/undoStack';
import { libraryWork } from '../../src/ai/libraryWork';
import { SongEditor } from '../../src/ai/songEditor';
import { browserKept } from '../../src/ui/ai/browserKept';
import { deleteSaved, onDeletion } from '../../src/ui/deletions';
import { instrumentStore } from '../../src/ui/library';
import { Saving } from '../../src/core/savings';
import { savedSongs } from '../../src/ui/songLibrary';

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  globalThis.localStorage = {
    getItem: k => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: k => void store.delete(k),
    clear: () => store.clear(), key: i => [...store.keys()][i] ?? null, get length() { return store.size; },
  } as Storage;
});

const lead = () => ({ name: 'Lead', modules: [makeModule('vco', 'vco1')], cables: [] });
const names = () => instrumentStore.read().map(x => `${x.name}:${x.value.desc ?? ''}`);

describe('saving that can be undone', () => {
  it('puts back the one saved over, in its place, and saves again on redo', () => {
    for (const n of ['A', 'B', 'C']) instrumentStore.save(n, { ...lead(), desc: n });
    const s = Saving.of(instrumentStore, 'b', { ...lead(), desc: 'new' })!;
    expect(names()).toEqual(['b:new', 'C:C', 'A:A']);
    expect(s.undo()).toBe(true);
    expect(names()).toEqual(['C:C', 'B:B', 'A:A']);
    expect(s.redo()).toBe(true);
    expect(names()[0]).toBe('b:new');
  });

  it('takes out one saved new', () => {
    const s = Saving.of(instrumentStore, 'New', lead())!;
    s.undo();
    expect(instrumentStore.read()).toEqual([]);
  });
});

describe('the library in an answer', () => {
  it('saves and deletes as one undo step with the answer’s other changes', async () => {
    savedSongs.save('Old', songFromPatch(lead()));
    const stack = new UndoStack<Song>();
    let song: Song = { ...songFromPatch(lead()), name: 'Mine' };
    onDeletion(d => stack.record(d, `Deleted “${d.name}”`));
    const editor = new SongEditor({
      song: () => song, shownTrack: () => song.tracks[0].id,
      world: () => ({ instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#222222'] }),
      setSong: (s, label) => { stack.begin(song, label); song = s; },
      openTransaction: () => stack.openTransaction(song), commit: label => stack.commit(song, label), rendered: async () => {},
    });
    const app = { song: () => song, shownTrack: () => song.tracks[0].id, kept: browserKept, remove: deleteSaved, record: (d: Saving<unknown>, label: string) => stack.record(d, label), loadSong: (s: Song) => s };
    const r = await editor.apply(() => libraryWork({ operations: [{ op: 'saveSong' }, { op: 'saveInstrument', name: 'Mine too' }, { op: 'deleteSong', name: 'Old' }] }, app));
    expect(r.error).toBe(false);
    expect(r.changes!.map(c => c.text)).toEqual(['Saved the song “Mine” in this browser', 'Saved the instrument “Mine too” in this browser', 'Deleted the song “Old” from this browser']);
    expect(savedSongs.read().map(x => x.name)).toEqual(['Mine']);
    editor.ended();
    expect(stack.counts.past).toBe(1);
    stack.undo(song);
    expect(savedSongs.read().map(x => x.name)).toEqual(['Old']);
    expect(instrumentStore.read()).toEqual([]);
  });

  it('says back an input that is wrong, and holds nothing', async () => {
    const stack = new UndoStack<Song>(), song = songFromPatch(lead());
    const editor = new SongEditor({
      song: () => song, shownTrack: () => song.tracks[0].id, world: () => ({ instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: [], cablePalette: [] }),
      setSong: () => {}, openTransaction: () => stack.openTransaction(song), commit: label => stack.commit(song, label), rendered: async () => {},
    });
    const r = await editor.apply(() => libraryWork({ operations: [{ op: 'openSong', name: 'Nowhere' }] }, { song: () => song, shownTrack: () => song.tracks[0].id, kept: browserKept, remove: deleteSaved, record: () => {}, loadSong: s => s }));
    expect(r).toMatchObject({ error: true });
    expect(stack.transacting).toBe(false);
  });
});
