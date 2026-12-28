import { describe, expect, it } from 'vitest';
import { libraryText, planLibrary, type LibraryWorld } from '../../../src/core/ai/libraryTools';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { makeModule } from '../../../src/core/patch';
import { addTrack, songFromPatch } from '../../../src/core/song';

const world: LibraryWorld = {
  savedSongs: ['Night drive'], savedInstruments: ['Warm pad'], exampleSongs: ['Demo'],
  isExample: s => s.example === 'Demo', isBuiltin: p => p.builtin === 'Basic voice', isExampleInstrument: n => n.toLowerCase() === 'basic voice',
};
const song = addTrack({ ...songFromPatch({ name: 'Lead', modules: [makeModule('vco', 'vco1')], cables: [] }), name: 'Night drive' }, { name: 'Empty', modules: [], cables: [] });
const shown = song.tracks[0].id;
const plan = (...operations: object[]) => planLibrary({ operations }, song, shown, world);
const fails = (fn: () => unknown, message: RegExp) => { expect(fn).toThrow(ToolInputError); expect(fn).toThrow(message); };

describe('the assistant’s library', () => {
  it('saves the song under its own name, saying it saves over the one there, and an instrument by track', () => {
    expect(plan({ op: 'saveSong' }, { op: 'saveInstrument', name: 'Buzz' }, { op: 'saveInstrument', track: 'Lead', name: 'warm PAD' })).toEqual([
      { do: 'saveSong', name: 'Night drive', over: true },
      { do: 'saveInstrument', track: shown, name: 'Buzz', over: false },
      { do: 'saveInstrument', track: shown, name: 'Warm pad', over: true },
    ]);
  });

  it('finds names as the operations before have left them', () => {
    expect(plan({ op: 'deleteSong', name: 'night drive' }, { op: 'saveSong', name: 'Night drive' })).toEqual([
      { do: 'deleteSong', name: 'Night drive' }, { do: 'saveSong', name: 'Night drive', over: false },
    ]);
    fails(() => plan({ op: 'deleteInstrument', name: 'Warm pad' }, { op: 'deleteInstrument', name: 'Warm pad' }), /No instrument “Warm pad”/);
  });

  it('opens saved songs before examples', () => {
    expect(plan({ op: 'openSong', name: 'demo' }, { op: 'openSong', name: 'NIGHT DRIVE' })).toEqual([
      { do: 'openSong', name: 'Demo', example: true }, { do: 'openSong', name: 'Night drive', example: false },
    ]);
  });

  it('tells the user’s own from an example of the same name', () => {
    const both = { ...world, savedSongs: ['Demo'] }, on = (s: typeof song, ...operations: object[]) => planLibrary({ operations }, s, shown, both);
    expect(on(song, { op: 'openSong', name: 'Demo' }, { op: 'openSong', name: 'demo', example: true })).toEqual([
      { do: 'openSong', name: 'Demo', example: false }, { do: 'openSong', name: 'Demo', example: true },
    ]);
    expect(on({ ...song, name: 'Demo', example: false }, { op: 'saveSong' })).toEqual([{ do: 'saveSong', name: 'Demo', over: true }]);
    fails(() => on(song, { op: 'openSong', name: 'Night drive', example: true }), /no example song/);
  });

  it('keeps the examples as they are, and refuses what is not there', () => {
    const demo = { ...song, name: 'Demo', example: 'Demo', tracks: song.tracks.map(t => ({ ...t, instrument: { ...t.instrument, name: 'Basic voice', builtin: 'Basic voice' } })) };
    const onDemo = (...operations: object[]) => planLibrary({ operations }, demo, shown, world);
    fails(() => onDemo({ op: 'saveSong' }), /example song.*another name/);
    fails(() => onDemo({ op: 'saveInstrument' }), /example instrument/);
    fails(() => plan({ op: 'openSong', name: 'demo' }, { op: 'saveSong' }), /“Demo” is an example song/);
    expect(onDemo({ op: 'saveSong', name: 'Demo 2' })).toEqual([{ do: 'saveSong', name: 'Demo 2', over: false }]);
    fails(() => plan({ op: 'deleteSong', name: 'Demo' }), /examples cannot be deleted/);
    fails(() => plan({ op: 'openSong', name: 'Tune' }), /no saved or example song “Tune”/);
    fails(() => plan({ op: 'saveInstrument', track: song.tracks[1].id, name: 'X' }), /no modules/);
    fails(() => plan({ op: 'saveSong', title: 'x' }), /takes no “title”/);
    fails(() => plan({ op: 'export' }), /no library operation “export”/);
    fails(() => planLibrary({ operations: [{ op: 'saveSong' }], all: true }, song, shown, world), /takes no “all”/);
  });

  it('says what it did in the user’s words', () => {
    expect(libraryText({ do: 'saveSong', name: 'A', over: true }, song)).toBe('Saved over the song “A” in this browser');
    expect(libraryText({ do: 'openSong', name: 'Demo', example: true }, song)).toBe('Opened the example song “Demo” in place of “Night drive”');
  });
});
