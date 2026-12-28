// How much of the computer a song's sound takes: at most, timed when its modules or cables change, and now, by the voices that are awake.
import { useEffect, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { measureLoadRange } from '../audio/offline';
import { songEnginePatch, type Song } from '../core/song';
import { loadNow, type LoadRange } from '../core/soundLoad';
import { useLatest } from './hooks';
import { loadTiming } from './loadTiming';

/** How long the song must keep its shape before it is timed again, in ms. */
const SETTLE_MS = 1500;
/** How often the awake voices are counted, in ms, and how many counts make one figure: a note shorter than a figure is counted for its part. */
const COUNT_MS = 125, COUNTS = 8;

/** The tracks whose instruments rest, as they are frozen. */
export type Resting = { has(trackId: string): boolean };

/** The load now and at most, as shares of real time; null until it is timed. shape: changes with what makes the song heavier or lighter. */
export function useSoundLoad(engine: Engine, song: Song, resting: Resting, shape: string): { now: number; most: number } | null {
  const [range, setRange] = useState<LoadRange | null>(null), [awake, setAwake] = useState(0);
  const songRef = useLatest(song), restingRef = useLatest(resting), { sampleRate } = engine.ctx;

  useEffect(() => {
    let live = true;
    const t = window.setTimeout(async () => {
      await loadTiming.ready();
      if (!live) return;
      try { const r = await measureLoadRange(songEnginePatch(songRef.current, restingRef.current), sampleRate); if (live) setRange(r); } catch { /* the browser cannot render offline */ }
    }, SETTLE_MS);
    return () => { live = false; clearTimeout(t); };
  }, [shape, sampleRate, songRef, restingRef]);

  useEffect(() => {
    let sum = 0, counts = 0;
    const t = window.setInterval(() => {
      sum += engine.awake();
      if (++counts < COUNTS) return;
      setAwake(sum / counts);
      sum = counts = 0;
    }, COUNT_MS);
    return () => clearInterval(t);
  }, [engine]);

  // Paused, nothing is computed at all
  return range && { now: engine.isRunning() ? loadNow(range, awake) : 0, most: range.most };
}
