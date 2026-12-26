// The rows of the drum view: which drums have one while the piano roll is open.
import { useMemo, useState, useSyncExternalStore } from 'react';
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
