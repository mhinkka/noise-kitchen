// The Song menu in the tracks' toolbar: the song's properties, a new song, the songs saved in this browser, and the examples.
import type { Song } from '../core/song';
import { songName } from '../core/songShare';
import { EXAMPLE_SONGS } from '../songs';
import { DropMenu, type MenuEntry } from './dropMenu';
import { songSummary } from './songDialog';
import { savedSongs } from './songLibrary';

/** What the Song menu does. */
export interface SongActions {
  /** Opens Song properties. */
  onManage(): void;
  onNew(): void;
  /** Opens a saved or example song in place of the one worked on. */
  onLoad(s: Song): void;
}

/** The Song button and menu; the button shows the song's name. */
export function SongMenu({ song, actions }: { song: Song; actions: SongActions }) {
  const name = songName(song);
  const entries = (): MenuEntry[] => [
    { key: 'manage', label: 'Song properties…', title: 'Name the song, save it in this browser, share it as a link, export its audio, or import and export it as a file. Ctrl+S saves it at once.', onSelect: actions.onManage },
    { key: 'new', label: 'New song', title: 'Starts over with one track. Undo brings back the song you had.', sep: true, onSelect: actions.onNew },
    {
      kind: 'sub', key: 'mine', label: 'My songs', empty: 'No saved songs yet. Save one from Song properties, or press Ctrl+S.',
      items: savedSongs.read().sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })).map(s => ({
        key: s.name, label: s.name, title: songSummary(s.value), tipTitle: s.name, cur: s.name === name,
        onSelect: () => actions.onLoad({ ...s.value, name: s.name }),
      })),
    },
    {
      kind: 'sub', key: 'examples', label: 'Example songs', title: 'Finished songs to play, take apart and change. Undo brings back the song you had.',
      items: EXAMPLE_SONGS.map(s => ({
        key: s.name, label: s.name, title: s.desc, tipTitle: s.name, markdown: true, holdTip: true, cur: s.name === name,
        onSelect: () => actions.onLoad(s.make()),
      })),
    },
  ];
  return <DropMenu label="Song" buttonClass="inst song" title={`Song: ${songSummary(song)}`} button={<span className="inst-name">{name}</span>} entries={entries} />;
}
