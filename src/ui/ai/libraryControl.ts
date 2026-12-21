// Carries out the assistant's library tool in the app: saves with the Saving deed (ui/savings.ts), deletes with deleteSaved, and opens a
// song as the Song menu does. The steps are planned and checked first in core/ai/libraryTools.ts; this gives them to the SongEditor as
// work ready to be done, so that all of it is part of the answer's one undo step (decision 52).
import { withInfo } from '../../core/instrumentInfo';
import { libraryText, planLibrary, type LibraryWorld } from '../../core/ai/libraryTools';
import type { Change } from '../../core/ai/operations';
import { ToolInputError } from '../../core/ai/toolInput';
import type { Song } from '../../core/song';
import { isPresetName } from '../../presets';
import { EXAMPLE_SONGS, isExampleSong } from '../../songs';
import { deleteSaved } from '../deletions';
import { instrumentStore } from '../library';
import { Saving } from '../savings';
import { savedSongs } from '../songLibrary';
import type { Deed } from '../useHistory';
import type { Ready } from './songEditor';

/** What the library needs of the app. */
export interface LibraryApp {
  song(): Song;
  shownTrack(): string;
  /** Records a deed done outside the song as a step of its history (in the answer's transaction). */
  record(deed: Deed, label: string): void;
  /** Opens a song in place of the one open, as the Song menu does; gives the song as opened. */
  loadSong(s: Song): Song;
}

/** The library as it is now. */
export const libraryWorld = (): LibraryWorld => ({
  savedSongs: savedSongs.read().map(x => x.name),
  savedInstruments: instrumentStore.read().map(x => x.name),
  exampleSongs: EXAMPLE_SONGS.map(x => x.name),
  isExampleSong, isExampleInstrument: isPresetName,
});

/** The library tool's input planned, as work for the SongEditor. Throws a ToolInputError for an input that is wrong. */
export function libraryWork(input: unknown, app: LibraryApp): Ready {
  const before = app.song(), steps = planLibrary(input, before, app.shownTrack(), libraryWorld());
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
            const d = Saving.of(savedSongs, st.name, { ...song, name: st.name });
            if (!d) full();
            else app.record(d, text);
            break;
          }
          case 'saveInstrument': {
            const t = song.tracks.find(x => x.id === st.track)!, d = Saving.of(instrumentStore, st.name, withInfo(t.instrument, { name: st.name }));
            if (!d) full();
            else app.record(d, text);
            break;
          }
          case 'openSong': {
            const s = st.example ? EXAMPLE_SONGS.find(x => x.name === st.name)!.make() : savedSongs.read().find(x => x.name === st.name)!.value;
            song = app.loadSong(s);
            break;
          }
          case 'deleteSong':
          case 'deleteInstrument':
            if (!deleteSaved(st.do === 'deleteSong' ? savedSongs : instrumentStore, st.name)) throw new ToolInputError(`This browser would not change what it keeps, so “${st.name}” was not deleted.`);
            break;
        }
      });
    },
  };
}
