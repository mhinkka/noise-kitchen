// The Song menu in the tracks' toolbar: the song's properties, a new song, and the songs saved in this browser.
import type { Song } from '../core/song';
import { songName } from '../core/songShare';
import { DropMenu, type MenuEntry } from './dropMenu';
import { songSummary } from './songDialog';
import { savedSongs } from './songLibrary';

/** What the Song menu does. */
export interface SongActions {
  /** Opens Song properties. */
  onManage(): void;
  onNew(): void;
  /** Opens a saved song in place of the one worked on. */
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
  ];
  return <DropMenu label="Song" buttonClass="inst song" title={`Song: ${songSummary(song)}`} button={<span className="inst-name">{name}</span>} entries={entries} />;
}
