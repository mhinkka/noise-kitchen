// The rows of the drum editor: which drums have one while the piano roll is open, and which are used or played without one.
import { useMemo, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { countHits } from '../../core/drumLayout';
import { isDrum, RollRows } from '../../core/rollRows';
import type { Clip, Track } from '../../core/song';

/** What of the drums has no row, so that the view can tell of it: those with hits in the clip, and others that were played by hand. */
export interface HiddenDrums { hits: readonly number[]; played: readonly number[] }

const NONE: HiddenDrums = { hits: [], played: [] };

/** The rows for the drums of a track, and what is hidden in a clip of it. on: whether the drum editor shows; without it, every pitch has a row. */
export function useDrumRows(engine: Engine, track: Track, clip: Clip, on: boolean) {
  const held = useSyncExternalStore(engine.held.subscribe, () => engine.held.of(track.id)), chosen = track.instrument.drums?.shown;
  // A drum keeps the row it once had while the roll is open: rows that went with their last hit would slip away under the pointer
  const [used, setUsed] = useState<ReadonlySet<number>>(new Set()), [played, setPlayed] = useState<ReadonlySet<number>>(new Set());
  const now = [...held].filter(isDrum), more = [...track.clips.flatMap(c => c.notes.map(n => n.pitch)), ...now].filter(p => !used.has(p));
  if (on && more.length) setUsed(new Set([...used, ...more]));
  if (on && now.some(p => !played.has(p))) setPlayed(new Set([...played, ...now]));
  const rows = useMemo(() => (!on ? RollRows.every : chosen ? RollRows.of(chosen) : RollRows.drums(used)), [on, chosen, used]);
  const hidden = useMemo((): HiddenDrums => {
    if (!on || !chosen) return NONE;
    const hits = [...countHits(clip.notes).keys()].filter(p => !rows.has(p));
    return { hits, played: [...played].filter(p => !rows.has(p) && !hits.includes(p)).sort((a, b) => a - b) };
  }, [on, chosen, clip.notes, played, rows]);
  return { rows, held, hidden };
}
