// Carries out the assistant's library tool: saves with the Saving deed (core/savings.ts), and deletes and opens songs as the app it is given
// does (LibraryApp), in the places it is given. The steps are planned and checked first in core/ai/libraryTools.ts; this gives them to the SongEditor as
// work ready to be done, so that all of it is part of the answer's one undo step (decision 52).
import { withInfo } from '../core/instrumentInfo';
import { libraryText, planLibrary, type LibraryWorld } from '../core/ai/libraryTools';
import type { Change } from '../core/ai/operations';
import { ToolInputError } from '../core/ai/toolInput';
import type { Song } from '../core/song';
import { renameSong } from '../core/songShare';
import { isBuiltin, presetNamed } from '../presets';
import { EXAMPLE_SONGS, isExample } from '../songs';
import { Saving, type Removable } from '../core/savings';
import type { Deed } from '../core/undoStack';
import type { Kept } from './savedReader';
import type { Ready } from './songEditor';

/** What the library needs of the app. */
export interface LibraryApp {
  song(): Song;
  shownTrack(): string;
  /** Where songs and instruments are saved. */
  kept: Pick<Kept, 'songs' | 'instruments'>;
  /** Deletes the thing of that name so that Undo brings it back; false if it could not be. */
  remove(from: Removable, name: string): boolean;
  /** Records a deed done outside the song as a step of its history (in the answer's transaction). */
  record(deed: Deed, label: string): void;
  /** Opens a song in place of the one open, as the Song menu does; gives the song as opened. */
  loadSong(s: Song): Song;
}

/** The library as it is now. */
export const libraryWorld = ({ songs, instruments }: LibraryApp['kept']): LibraryWorld => ({
  savedSongs: songs.read().map(x => x.name),
  savedInstruments: instruments.read().map(x => x.name),
  exampleSongs: EXAMPLE_SONGS.map(x => x.name),
  isExample, isBuiltin, isExampleInstrument: name => !!presetNamed(name),
});

/** The library tool's input planned, as work for the SongEditor. Throws a ToolInputError for an input that is wrong. */
export function libraryWork(input: unknown, app: LibraryApp): Ready {
  const before = app.song(), { songs, instruments } = app.kept, steps = planLibrary(input, before, app.shownTrack(), libraryWorld(app.kept));
  const changes: Change[] = steps.map(st => ({ text: libraryText(st, before), ...(st.do === 'saveInstrument' ? { track: st.track } : {}) }));
  return {
    changes,
    carryOut: () => {
      // What is saved is the song as it is by then: a song opened by an earlier step is the one saved
      let song = before;
      const full = () => { throw new ToolInputError('This browser would not store more: its space may be full. Nothing more was saved.'); };
      steps.forEach((st, i) => {
        const text = changes[i].text;
        switch (st.do) {
          case 'saveSong': {
            const d = Saving.of(songs, st.name, renameSong(song, st.name));
            if (!d) full();
            else app.record(d, text);
            break;
          }
          case 'saveInstrument': {
            const t = song.tracks.find(x => x.id === st.track)!, d = Saving.of(instruments, st.name, withInfo(t.instrument, { name: st.name }));
            if (!d) full();
            else app.record(d, text);
            break;
          }
          case 'openSong': {
            const s = st.example ? EXAMPLE_SONGS.find(x => x.name === st.name)!.make() : { ...songs.read().find(x => x.name === st.name)!.value, name: st.name };
            song = app.loadSong(s);
            break;
          }
          case 'deleteSong':
          case 'deleteInstrument':
            if (!app.remove(st.do === 'deleteSong' ? songs : instruments, st.name)) throw new ToolInputError(`This browser would not change what it keeps, so “${st.name}” was not deleted.`);
            break;
        }
      });
    },
  };
}
