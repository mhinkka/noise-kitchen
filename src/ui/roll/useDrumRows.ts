// The rows of the drum view: which drums have one while the piano roll is open, and scrolling to a drum that is played by hand, so that its name is
// there to light up whatever it is played with: the computer keyboard, pads or MIDI.
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { Engine } from '../../audio/Engine';
import { isDrum, RollRows } from '../../core/rollRows';
import type { Track } from '../../core/song';

/** The rows for the drums of a track, and whether all there are have one. on: whether the drum view shows; without it, every pitch has a row. */
export function useDrumRows(engine: Engine, track: Track, on: boolean) {
  const held = useSyncExternalStore(engine.held.subscribe, () => engine.held.of(track.id));
  // A drum keeps the row it once had while the roll is open: rows that went with their last hit would slip away under the pointer
  const [all, setAll] = useState(false), [used, setUsed] = useState<ReadonlySet<number>>(new Set());
  const more = [...track.clips.flatMap(c => c.notes.map(n => n.pitch)), ...[...held].filter(isDrum)].filter(p => !used.has(p));
  if (on && more.length) setUsed(new Set([...used, ...more]));
  const rows = useMemo(() => (on ? RollRows.drums(used, all) : RollRows.every), [on, used, all]);
  return { rows, held, all, setAll };
}

/** Scrolls to a drum as it is played by hand, if its row is out of sight. row: how high one is; over: the element all rows are in. */
export function useDrumInSight(scroller: RefObject<HTMLElement>, over: RefObject<HTMLElement>, { rows, held }: { rows: RollRows; held: ReadonlySet<number> }, row: number, on: boolean) {
  const before = useRef(held);
  useLayoutEffect(() => {
    const s = scroller.current, was = before.current, played = [...held].filter(p => !was.has(p) && isDrum(p)).pop();
    before.current = held;
    if (!on || !s || !over.current || played === undefined) return;
    // The ruler above and the strip below lie over the rows
    const room = s.clientHeight - over.current.offsetTop - (s.querySelector<HTMLElement>('.roll-lane')?.offsetHeight ?? 0);
    s.scrollTo({ top: rows.inSight(played, { top: s.scrollTop, room, row }), behavior: 'instant' });
  }, [scroller, over, rows, held, row, on]);
}
