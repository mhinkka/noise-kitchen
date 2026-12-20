// How the tracks view changes the song: in undoable steps, and with a draft that shows a drag before it counts.
import { useCallback, useMemo, useRef, useState } from 'react';
import type { Song } from '../../core/song';
import { useLatest } from '../hooks';

/** What the view needs to change the song (see History). */
export interface SongEdits {
  /** Records an undo step for the changes that follow. */
  begin(): void;
  /** Changes the song without an undo step. */
  set(fn: (s: Song) => Song): void;
  /** Records an undo step and changes the song. */
  change(fn: (s: Song) => Song): void;
}

/** A change that is shown but not yet made. */
export interface Draft {
  /** The song with the change, or as it is without one. */
  shown: Song;
  /** Shows a change in place of the last one; null shows the song as it is. */
  preview(fn: ((s: Song) => Song) | null): void;
  /** Makes the change shown, as one undo step. */
  commit(): void;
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
  const commit = useCallback(() => {
    const change = fnRef.current;
    preview(null);
    if (change && change(songRef.current) !== songRef.current) editsRef.current.change(change);
  }, [preview, songRef, editsRef]);
  const shown = useMemo(() => (fn ? fn(song) : song), [fn, song]);
  return { shown, preview, commit };
}
