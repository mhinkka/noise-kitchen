// The Song menu in the tracks' toolbar: the song's properties, a new song, the songs saved in this browser, and the examples.
import { useMemo } from 'react';
import type { Song } from '../core/song';
import { songInstruments } from '../core/songInstruments';
import { songName } from '../core/songShare';
import { EXAMPLE_SONGS } from '../songs';
import { DropMenu, type MenuEntry, type TipSource } from './dropMenu';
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

/**
 * A song's tooltip: its name, its description (Markdown) or a few words on it, and its instruments, each of
 * which opens its own tooltip. On a touch screen a long press opens it.
 */
export function songTip(name: string, song: Song, desc?: string): TipSource {
  return { title: desc ?? songSummary(song), tipTitle: name, instruments: songInstruments(song), holdTip: true, markdown: true };
}

/** The Song button and menu; the button shows the song's name, and its tooltip is the song's. */
export function SongMenu({ song, actions }: { song: Song; actions: SongActions }) {
  const name = songName(song);
  // Worked out again only when the song changes
  const ownTip = useMemo(() => songTip(name, song), [name, song]);
  const entries = (): MenuEntry[] => [
    { key: 'manage', label: 'Song properties…', title: 'Name the song, save it in this browser, share it as a link, export its audio, or import and export it as a file. Ctrl+S saves it at once.', onSelect: actions.onManage },
    { key: 'new', label: 'New song', title: 'Starts over with one track. Undo brings back the song you had.', sep: true, onSelect: actions.onNew },
    {
      kind: 'sub', key: 'mine', label: 'My songs', empty: 'No saved songs yet. Save one from Song properties, or press Ctrl+S.',
      items: savedSongs.read().sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true })).map(s => ({
        key: s.name, label: s.name, ...songTip(s.name, s.value), cur: s.name === name,
        onSelect: () => actions.onLoad({ ...s.value, name: s.name }),
      })),
    },
    {
      kind: 'sub', key: 'examples', label: 'Example songs', title: 'Finished songs to play, take apart and change. Undo brings back the song you had.',
      items: EXAMPLE_SONGS.map(s => ({
        key: s.name, label: s.name, ...songTip(s.name, s.make(), s.desc), cur: s.name === name,
        onSelect: () => actions.onLoad(s.make()),
      })),
    },
  ];
  return <DropMenu label="Song" buttonClass="inst song" buttonTip={ownTip} button={<span className="inst-name">{name}</span>} entries={entries} />;
}
