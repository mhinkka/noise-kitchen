// Scrolling the piano roll up or down to what is played by hand, whatever it is played with: the computer keyboard, pads or MIDI. A drum is always
// followed, so that its name is there to light up; in the view of all pitches only while notes are written, by recording or step input.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { isDrum, type RollRows } from '../../core/rollRows';
import type { Note } from '../../core/song';

/** How many rows are shown beyond a note that was scrolled to, so that those played next to it are in sight too. */
const BEYOND = 2;
const placeOf = (n: Note) => `${n.pitch} ${n.start}`;

/** What the roll shows. row: how high a row is; drumView: whether its rows are drums; notes: those of the clip; writing: whether what is played is written into it. */
interface Shown { rows: RollRows; held: ReadonlySet<number>; row: number; drumView: boolean; notes: readonly Note[]; writing: boolean }

/** Scrolls to a pitch. over: the element all rows are in; whole: whether all of its row must show; beyond: how many rows more, where it has to scroll. */
function show(s: HTMLElement | null, over: HTMLElement | null, rows: RollRows, pitch: number, how: { row: number; whole: boolean; beyond: number }) {
  if (!s || !over || !rows.has(pitch)) return;
  // The ruler above and the strip below lie over the rows
  const room = s.clientHeight - over.offsetTop - (s.querySelector<HTMLElement>('.roll-lane')?.offsetHeight ?? 0);
  s.scrollTo({ top: rows.inSight(pitch, { top: s.scrollTop, room, ...how }), behavior: 'instant' });
}

/** Keeps in sight what is played, and what is written of it. over: the element all rows are in. */
export function usePlayedInSight(scroller: RefObject<HTMLElement>, over: RefObject<HTMLElement>, { rows, held, row, drumView, notes, writing }: Shown) {
  // As a key goes down. One of which a part shows may be under the pointer, and must not slip away from it
  const before = useRef(held), latest = useRef<number>();
  useLayoutEffect(() => {
    const was = before.current, played = [...held].filter(p => !was.has(p) && (!drumView || isDrum(p))).pop();
    before.current = held;
    if (played === undefined) return;
    latest.current = played;
    if (drumView || writing) show(scroller.current, over.current, rows, played, { row, whole: false, beyond: writing ? BEYOND : 0 });
  }, [scroller, over, rows, row, held, drumView, writing]);

  // As the note is written, once its key is up: now it can be shown whole. While others are still held, the view stays with those
  const had = useRef<ReadonlySet<string> | null>(null);
  useLayoutEffect(() => {
    const was = had.current;
    had.current = new Set(notes.map(placeOf));
    if (!was) return; // those there as the roll opens are not new
    const added = notes.filter(n => !was.has(placeOf(n)));
    const pitch = (added.find(n => n.pitch === latest.current) ?? added[added.length - 1])?.pitch;
    if (writing && !held.size && pitch !== undefined) show(scroller.current, over.current, rows, pitch, { row, whole: true, beyond: BEYOND });
  }, [scroller, over, rows, row, notes, writing, held]);
}
