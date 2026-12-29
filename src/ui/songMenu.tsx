// The Song menu in the tracks' toolbar: the song's properties, going back to how it was saved, having the assistant modify it, a new song, the songs saved in this browser,
// and those and the examples by category, with a search.
import { useMemo } from 'react';
import { songCategories } from '../core/categories';
import type { Song } from '../core/song';
import { songInstruments } from '../core/songInstruments';
import { songName } from '../core/songShare';
import { EXAMPLE_SONGS, isExample } from '../songs';
import { Choices, type Choice } from './choices';
import { deleteSaved } from './deletions';
import { DropMenu } from './dropMenu';
import { asGroup, type MenuEntry, type MenuItem, type TipSource } from './menuLists';
import type { SongRef } from './properties/tipOpens';
import { songEntries } from './copyEntries';
import { songSummary } from './songDialog';
import { savedSongs, unchangedSong } from './songLibrary';
import { beginning } from './templates/templateMenu';
import { defaultTemplate } from './templates/templateStore';

/** What the Song menu does. */
export interface SongActions {
  /** Saves the song under its name, or opens Song properties to give it one. */
  onSave(): void;
  /** Opens Song properties. */
  onManage(): void;
  /** Asks how the assistant is to modify the song; left out while it is not enabled. */
  onModify?(): void;
  /** Copies the song, to be pasted in another tab or browser. */
  onCopy(): void;
  /** Pastes whatever was copied, here or in another tab or browser. */
  onPaste(): void;
  onNew(): void;
  /** Opens a saved or example song in place of the one worked on. */
  onLoad(s: Song): void;
  /** Puts the song back to how it was saved, or came as an example. */
  onReload(unchanged: Song): void;
  /** Imports a MIDI file, asking for one unless it is given. */
  onMidi(file?: File): void;
}

/**
 * A song's tooltip: its name, its description (Markdown) or a few words on it, and its instruments, each of
 * which opens its own tooltip. On a touch screen a long press opens it. opens: where the song is, for a click on the tooltip to open its properties.
 */
export function songTip(name: string, song: Song, opens: SongRef): TipSource {
  return { title: song.desc ?? songSummary(song), tipTitle: name, instruments: songInstruments(song), holdTip: true, markdown: true, opens };
}

/** Every song to choose, the examples and those saved in this browser. onLoad gets the one chosen; current: the one to mark. */
export function songsToChoose(onLoad: (s: Song) => void, current?: Song) {
  const isCurrent = (name: string, mine: boolean) => !!current && name === songName(current) && mine !== isExample(current);
  const choice = (key: string, name: string, value: Song, mine: boolean): Choice<Song> => ({
    name, value, mine, category: value.category,
    entry: () => ({ key, label: name, ...songTip(name, value, { song: mine ? 'saved' : 'example', name }), cur: isCurrent(name, mine), onSelect: () => onLoad(value),
      remove: mine ? { name, run: () => deleteSaved(savedSongs, name) } : undefined }),
  });
  return new Choices([
    ...EXAMPLE_SONGS.map(s => choice(s.name, s.name, s.make(), false)),
    ...savedSongs.read().map(s => choice('my:' + s.name, s.name, { ...s.value, name: s.name }, true)),
  ], songCategories, {
    example: 'example', saved: 'My songs', none: 'No saved songs yet. Save song in this menu keeps the one you have.',
    placeholder: 'Search songs by name', noMatch: 'No song has that in its name.', emptyCategory: 'No song in this category yet.',
  });
}

/** The Song button and menu; the button shows the song's name, and its tooltip is the song's. */
export function SongMenu({ song, actions }: { song: Song; actions: SongActions }) {
  const name = songName(song);
  // Worked out again only when the song changes
  const ownTip = useMemo(() => songTip(name, song, { song: 'now' }), [name, song]);
  const entries = (): MenuEntry[] => {
    const all = songsToChoose(actions.onLoad, song), unchanged = unchangedSong(song);
    // What is about this song. A line stands under an entry with `sep`
    const own: MenuItem[] = [
      { key: 'save', label: 'Save song', keys: 'Ctrl+S', title: 'Keeps the song in this browser under its name, in place of the one saved there before. If it has no name of its own yet, Song properties opens to give it one.', onSelect: actions.onSave },
      { key: 'manage', label: 'Song properties…', title: 'Name, describe and categorise the song, save it in this browser, share it as a link, export its audio, or import and export it as a file.', onSelect: actions.onManage },
      ...(unchanged ? [{ key: 'reload', label: 'Reload song', title: 'Opens the song again as you last saved it, or an example song as it came, without the changes made since. Undo brings them back.', onSelect: () => actions.onReload(unchanged) }] : []),
      ...(actions.onModify ? [{ key: 'modify', label: 'Modify with the assistant…', disabled: !song.tracks.some(t => t.clips.length),
        title: 'Has the assistant work on the whole song by itself: its sounds, effects and mix and, if you allow it, new parts and the order of the song. You choose how far it may go. Undo brings back the song as it was.', onSelect: actions.onModify }] : []),
    ];
    return [
      ...songEntries(actions.onCopy, actions.onPaste),
      ...asGroup(own),
      { key: 'new', label: 'New song', title: `Starts over with one track, which begins with ${beginning(defaultTemplate())}. Undo brings back the song you had.`, onSelect: actions.onNew },
      { key: 'midi', label: 'Import MIDI or tracker file…', title: 'Makes a song of a .mid file, with an instrument for each of its parts, or of a tracker’s .mod, .xm or .s3m file, with its own samples. You can also drop the file on the tracks.', sep: true, onSelect: () => actions.onMidi() },
      all.saved(),
      {
        kind: 'sub', key: 'by-category', label: 'Songs by Category', title: 'Example songs to play, take apart and change, and your own, by the kind of music. Give your own a category in Song properties. Undo brings back the song you had.',
        items: all.categories(), search: all.search(),
      },
    ];
  };
  return <DropMenu label="Song" buttonClass="inst song" buttonTip={ownTip} button={<><i className="pm-bar" style={{ background: songCategories.color(song.category) }} /><span className="inst-name">{name}</span></>} entries={entries} />;
}
