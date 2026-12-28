// What starts over when another song takes the place of the one worked on, as one is opened or started, or as Undo brings back the one before:
// the playhead goes to the start, and so do the views along the song, which would else show the bars where the last song was left.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Transport } from '../audio/transport';
import { isOtherSong, type Song } from '../core/song';

/** Counts the songs: a number that changes when another song is here, and stays while one is edited. */
export function useSongCount(song: Song): number {
  const [seen, setSeen] = useState({ song, count: 0 });
  if (seen.song === song) return seen.count;
  const count = seen.count + (isOtherSong(seen.song, song) ? 1 : 0);
  setSeen({ song, count }); // while rendering, so that nothing is drawn with the old count
  return count;
}

/**
 * Stops at the start when another song comes, by whatever way. Returns a function that does so at once for a song about to be opened, so that
 * whoever opens it can go on to play it from a place of its own.
 */
export function useStartOfSong(transport: Pick<Transport, 'stop' | 'seek'>, song: Song): (opened: Song) => void {
  const placed = useRef(song);
  const start = useCallback((s: Song) => {
    placed.current = s;
    transport.stop(); // which also ends a recording
    transport.seek(0);
  }, [transport]);
  useEffect(() => { if (isOtherSong(placed.current, song)) start(song); else placed.current = song; }, [song, start]);
  return start;
}

/** Scrolls a view back to its start when another song comes; one that is hidden then, as soon as it shows. count: from useSongCount. */
export function useScrolledToStart(ref: RefObject<HTMLElement>, count: number) {
  const was = useRef(count);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || was.current === count) return;
    // Hidden, it has no size and cannot be scrolled
    const go = () => { if (!el.clientHeight) return false; el.scrollTo({ left: 0, top: 0, behavior: 'instant' }); was.current = count; return true; };
    if (go()) return;
    const sizes = new ResizeObserver(() => { if (go()) sizes.disconnect(); });
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [ref, count]);
}
