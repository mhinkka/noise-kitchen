// The assistant's library tool: saving the song or a track's instrument in this browser, opening a saved or example song, and deleting
// saved songs and instruments. Each operation is checked and planned before anything is done, as the other tools are, against the names
// saved as they will be after the operations before it. Everything it does is undoable: deleting is a Deed already (ui/deletions.ts), and
// saving over something is made one (core/savings.ts), so none of it waits for the user's yes (decision 4 of docs/ai-plan.md, decision 52).
import type { BetaTool } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { MAX_INSTRUMENT_NAME } from '../instrumentInfo';
import { isSameName } from '../origin';
import { trackName, type Song } from '../song';
import { songName } from '../songShare';
import type { Patch } from '../types';
import { operationsOf } from './opFields';
import { ToolInputError, trackIn } from './toolInput';

/** What the library holds, and which songs and instruments are examples, which are not saved under their own names. */
export interface LibraryWorld {
  savedSongs: readonly string[];
  savedInstruments: readonly string[];
  /** The example songs, which can be opened. */
  exampleSongs: readonly string[];
  /** Whether the song open is one, rather than the user's own of the same name. */
  isExample(song: Song): boolean;
  isBuiltin(instrument: Patch): boolean;
  /** Whether an example instrument has a name. */
  isExampleInstrument(name: string): boolean;
}

/** One planned operation, with the names as they are stored. over: a saved one of that name is replaced. */
export type LibraryStep =
  | { do: 'saveSong'; name: string; over: boolean }
  | { do: 'saveInstrument'; track: string; name: string; over: boolean }
  | { do: 'openSong'; name: string; example: boolean }
  | { do: 'deleteSong'; name: string }
  | { do: 'deleteInstrument'; name: string };

/** The names of the library's operations. */
export const LIBRARY_OPS = ['saveSong', 'saveInstrument', 'openSong', 'deleteSong', 'deleteInstrument'] as const;

/** The tool. */
export const LIBRARY_TOOL: BetaTool = {
  name: 'library', eager_input_streaming: true,
  description: `Saves, opens and deletes songs and instruments kept in this browser (list_saved lists them). The operations are done in order, and all or none; like your other changes, they are part of the one step that the user's Undo takes back, deletions and saving over something included.
Operations, each an object with "op":
- saveSong {name?}: saves the song as it is now, under its own name if none is given; one saved under that name is replaced
- saveInstrument {track?, name?}: saves a track's instrument (the one on the rack if none), under its own name if none is given
- openSong {name, example?}: opens a saved or example song in place of the one open (Undo brings that back). Where the user has saved a song under the name of an example, theirs is opened, unless example is true
- deleteSong {name}, deleteInstrument {name}: deletes a saved one
An example that is open cannot be saved under its own name, nor deleted: save it under another. Save only when the user asks to.`,
  input_schema: {
    type: 'object', additionalProperties: false, required: ['operations'],
    properties: { operations: { type: 'array', items: { type: 'object' }, description: 'The operations, in order.' } },
  },
};

/** The name in a list that is the same as this one, case ignored. */
const named = (list: readonly string[], name: string) => list.find(x => x.trim().toLowerCase() === name.trim().toLowerCase());

/** Plans library's operations; shownTrack: the track on the rack. Throws a ToolInputError for anything wrong. */
export function planLibrary(input: unknown, song: Song, shownTrack: string, w: LibraryWorld): LibraryStep[] {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ToolInputError('The input must be an object.');
  const extra = Object.keys(input).filter(k => k !== 'operations');
  if (extra.length) throw new ToolInputError(`library takes no ${extra.map(k => `“${k}”`).join(', ')}.`);
  // The names as each operation finds them, after those before it
  const songs = [...w.savedSongs], insts = [...w.savedInstruments], steps: LibraryStep[] = [];
  let open = { name: song.name ?? '', example: w.isExample(song) };
  const nameOf = (given: string | undefined, own: string, what: string) => {
    const n = (given ?? own).trim().slice(0, MAX_INSTRUMENT_NAME);
    if (!n) throw new ToolInputError(`Give the ${what} a name to be saved under.`);
    return n;
  };
  for (const { op, f } of operationsOf((input as { operations?: unknown }).operations)) {
    switch (op) {
      case 'saveSong': {
        const name = nameOf(f.optStr('name'), open.name, 'song');
        if (open.example && isSameName(name, open.name)) throw new ToolInputError(`“${name}” is an example song, which cannot be saved over: save it under another name.`);
        const old = named(songs, name);
        steps.push({ do: 'saveSong', name: old ?? name, over: !!old });
        if (!old) songs.push(name);
        break;
      }
      case 'saveInstrument': {
        const t = f.has('track') ? trackIn(song, f.str('track')) : song.tracks.find(x => x.id === shownTrack) ?? song.tracks[0];
        const name = nameOf(f.optStr('name'), t.instrument.name ?? '', 'instrument');
        if (w.isBuiltin(t.instrument) && isSameName(name, t.instrument.name)) throw new ToolInputError(`“${name}” is an example instrument, which cannot be saved over: save it under another name.`);
        if (!t.instrument.modules.length) throw new ToolInputError(`The instrument of “${trackName(t)}” has no modules to save.`);
        const old = named(insts, name);
        steps.push({ do: 'saveInstrument', track: t.id, name: old ?? name, over: !!old });
        if (!old) insts.push(name);
        break;
      }
      case 'openSong': {
        const want = f.str('name'), mine = f.optBool('example') ? undefined : named(songs, want), ex = mine ? undefined : named(w.exampleSongs, want);
        if (!mine && !ex) throw new ToolInputError(`There is no ${f.optBool('example') ? '' : 'saved or '}example song “${want}”. list_saved lists them.`);
        open = { name: (mine ?? ex)!, example: !mine };
        steps.push({ do: 'openSong', ...open });
        break;
      }
      case 'deleteSong':
      case 'deleteInstrument': {
        const list = op === 'deleteSong' ? songs : insts, want = f.str('name'), have = named(list, want);
        if (!have) throw new ToolInputError(`No ${op === 'deleteSong' ? 'song' : 'instrument'} “${want}” is saved in this browser${(op === 'deleteSong' ? named(w.exampleSongs, want) : w.isExampleInstrument(want)) ? ': the examples cannot be deleted' : ''}.`);
        list.splice(list.indexOf(have), 1);
        steps.push({ do: op, name: have });
        break;
      }
      default: throw new ToolInputError(`There is no library operation “${op}”. They are: ${LIBRARY_OPS.join(', ')}.`);
    }
    f.done();
  }
  return steps;
}

/** What a step did, in the user's words; song: the song as it was before. */
export function libraryText(st: LibraryStep, song: Song): string {
  switch (st.do) {
    case 'saveSong': return `${st.over ? 'Saved over' : 'Saved'} the song “${st.name}” in this browser`;
    case 'saveInstrument': return `${st.over ? 'Saved over' : 'Saved'} the instrument “${st.name}” in this browser`;
    case 'openSong': return `Opened the ${st.example ? 'example' : 'saved'} song “${st.name}” in place of “${songName(song)}”`;
    case 'deleteSong': return `Deleted the song “${st.name}” from this browser`;
    case 'deleteInstrument': return `Deleted the instrument “${st.name}” from this browser`;
  }
}
