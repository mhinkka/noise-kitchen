// Scrolling the piano roll up or down to what is played by hand, whatever it is played with: the computer keyboard, pads or MIDI. A drum is always
// followed, so that its name is there to light up; in the view of all pitches only while notes are written, by recording or step input.
import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { isDrum, type RollRows } from '../../core/rollRows';
import type { Note } from '../../core/song';

/** How many rows are shown beyond a note that was scrolled to, so that those played next to it are in sight too. */
const BEYOND = 2;
const placeOf = (n: Note) => `${n.pitch} ${n.start}`;

/** What the roll shows. row: how high a row is; drumView: whether its rows are drums; notes: those of the clip; writing: whether what is played is written into it. */
interface Shown { rows: RollRows; held: ReadonlySet<number>; row: number; drumView: boolean; notes: readonly Note[]; writing: boolean }

/** Keeps in sight what is played, and what is written of it. over: the element all rows are in. */
export function usePlayedInSight(scroller: RefObject<HTMLElement>, over: RefObject<HTMLElement>, { rows, held, row, drumView, notes, writing }: Shown) {
  const show = useCallback((pitch: number, whole: boolean) => {
    const s = scroller.current;
    if (!s || !over.current) return;
    // The ruler above and the strip below lie over the rows
    const room = s.clientHeight - over.current.offsetTop - (s.querySelector<HTMLElement>('.roll-lane')?.offsetHeight ?? 0);
    s.scrollTo({ top: rows.inSight(pitch, { top: s.scrollTop, room, row, whole, beyond: writing ? BEYOND : 0 }), behavior: 'instant' });
  }, [scroller, over, rows, row, writing]);

  // As a key goes down. One of which a part shows may be under the pointer, and must not slip away from it
  const before = useRef(held), latest = useRef<number>();
  useLayoutEffect(() => {
    const was = before.current, played = [...held].filter(p => !was.has(p) && (!drumView || isDrum(p))).pop();
    before.current = held;
    if (played === undefined) return;
    latest.current = played;
    if (drumView || writing) show(played, false);
  }, [held, drumView, writing, show]);

  // As the note is written, once its key is up: now it can be shown whole. While others are still held, the view stays with those
  const had = useRef(new Set<string>());
  useLayoutEffect(() => {
    const was = had.current, added = notes.filter(n => !was.has(placeOf(n)));
    had.current = new Set(notes.map(placeOf));
    const pitch = (added.find(n => n.pitch === latest.current) ?? added[added.length - 1])?.pitch;
    if (writing && !held.size && pitch !== undefined) show(pitch, true);
  }, [notes, writing, held, show]);
}
