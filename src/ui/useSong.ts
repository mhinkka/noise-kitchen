// The song being worked on, with undo, and which of its tracks is on show. The rack edits the shown
// track's instrument through root, setRoot and changeRoot, as if it were the only one: each edit is
// written back into the song, so undo, saving and the audio engine always work on the whole thing.
import { useCallback, useState } from 'react';
import { keepLinks } from '../core/clipLinks';
import { trackToShow, updateInstrument, type Song, type Track } from '../core/song';
import type { Patch } from '../core/types';
import type { UndoStack } from '../core/undoStack';
import { useLatest } from './hooks';
import { useHistory, type History } from './useHistory';
import { keptText, useLeft } from './viewMemory';

/** The song, the track on show, and how to change them. */
export interface SongView {
  song: Song;
  /** The song's undo history. Its undo and redo also show the track they changed. */
  history: History<Song>;
  /** The track on show: the first one if the track last shown is gone. */
  track: Track;
  /** The same, for callbacks that must not be re-created when it changes. */
  trackRef: { readonly current: Track };
  /** Shows a track's instrument in the rack. */
  show(trackId: string): void;
  /** The shown track's whole instrument. */
  root: Patch;
  /** Changes that instrument without an undo step: use after begin(). */
  setRoot(next: Patch | ((p: Patch) => Patch)): void;
  /** Records an undo step and changes that instrument; the label says what the change does. */
  changeRoot(fn: (p: Patch) => Patch, label: string): void;
}

/** Keeps a song with undo, and which of its tracks is on show. undo: the steps to go on with. */
export function useSong(initial: Song, undo?: UndoStack<Song>): SongView {
  const inner = useHistory(initial, undo);
  const { value: song, set: innerSet, change: innerChange, undo: innerUndo, redo: innerRedo } = inner;
  const [shown, show] = useState(() => keptText('track') ?? initial.tracks[0].id);
  const track = song.tracks.find(t => t.id === shown) ?? song.tracks[0];
  useLeft('track', track.id);
  const trackRef = useLatest(track);
  const songRef = useLatest(song);

  // Whatever changes the song, linked clips stay alike
  const set = useCallback((next: Song | ((s: Song) => Song)) => innerSet(s => keepLinks(s, typeof next === 'function' ? next(s) : next)), [innerSet]);
  const change = useCallback((fn: (s: Song) => Song, label: string) => innerChange(s => keepLinks(s, fn(s)), label), [innerChange]);
  const setRoot = useCallback((next: Patch | ((p: Patch) => Patch)) => {
    const { id } = trackRef.current;
    set(s => updateInstrument(s, id, typeof next === 'function' ? next : () => next));
  }, [set, trackRef]);
  const changeRoot = useCallback((fn: (p: Patch) => Patch, label: string) => {
    const { id } = trackRef.current;
    change(s => updateInstrument(s, id, fn), label);
  }, [change, trackRef]);

  /** Shows the track an undo or redo changed, so it never happens out of sight. */
  const follow = useCallback((after: Song | undefined) => {
    if (after) show(trackToShow(songRef.current, after, trackRef.current.id));
    return after;
  }, [songRef, trackRef]);
  const goBack = useCallback(() => follow(innerUndo()), [follow, innerUndo]);
  const redo = useCallback(() => follow(innerRedo()), [follow, innerRedo]);

  return { song, history: { ...inner, set, change, undo: goBack, redo }, track, trackRef, show, root: track.instrument, setRoot, changeRoot };
}
