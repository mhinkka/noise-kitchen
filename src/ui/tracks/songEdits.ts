// How the tracks view changes the song: in undoable steps, and with a draft that shows a drag before it counts.
import { useCallback, useMemo, useRef, useState } from 'react';
import { keepLinks } from '../../core/clipLinks';
import { withLoopLeft, type Song } from '../../core/song';
import { useLatest } from '../hooks';

/** What the view needs to change the song (see History). */
export interface SongEdits {
  /** Records an undo step for the changes that follow, which the label tells. */
  begin(label: string): void;
  /** Changes the song without an undo step. */
  set(fn: (s: Song) => Song): void;
  /** Records an undo step and changes the song; the label says what the change does. */
  change(fn: (s: Song) => Song, label: string): void;
}

/** Takes the loop away once the playhead was put on a beat outside it by hand, as an undo step. See decision 191. */
export function leaveLoop(song: Song, edits: SongEdits, beat: number) {
  if (withLoopLeft(song, beat) !== song) edits.change(s => withLoopLeft(s, beat), 'Removed the loop');
}

/** A change that is shown but not yet made. */
export interface Draft {
  /** The song with the change, or as it is without one. */
  shown: Song;
  /** Shows a change in place of the last one; null shows the song as it is. */
  preview(fn: ((s: Song) => Song) | null): void;
  /** Makes the change shown, as one undo step that the label tells. */
  commit(label: string): void;
}

/**
 * Keeps a drag's change apart from the song until it is dropped. So a drag is one undo step, giving it up
 * leaves nothing behind, and the audio engine does not take over a new song at every move of the pointer.
 */
export function useDraft(song: Song, edits: SongEdits): Draft {
  const [fn, setFn] = useState<((s: Song) => Song) | null>(null);
  const fnRef = useRef(fn);
  const songRef = useLatest(song), editsRef = useLatest(edits);
  const preview = useCallback((next: ((s: Song) => Song) | null) => { fnRef.current = next; setFn(() => next); }, []);
  const commit = useCallback((label: string) => {
    const change = fnRef.current;
    preview(null);
    if (change && change(songRef.current) !== songRef.current) editsRef.current.change(change, label);
  }, [preview, songRef, editsRef]);
  const shown = useMemo(() => (fn ? keepLinks(song, fn(song)) : song), [fn, song]);
  return { shown, preview, commit };
}
