// How much of the computer each track's sound takes, for the track headers.
import { useEffect, useState } from 'react';
import { measureLoad } from '../../audio/offline';
import { enginePatch } from '../../core/bypass';
import type { Song } from '../../core/song';
import { useLatest } from '../hooks';
import { patchShape } from '../loadMeter';
import { loadTiming } from '../loadTiming';

/** How long the song must stay unchanged before its tracks are measured, in ms: after the toolbar's meter. */
const SETTLE_MS = 2500;

/**
 * Each track's load by track id, as a share of real time, measured a while after its modules or cables change.
 * A track that is switched off, or not measured yet, has none. on: whether to measure at all.
 */
export function useTrackLoads(song: Song, sampleRate: number, on: boolean): ReadonlyMap<string, number> {
  const [loads, setLoads] = useState<ReadonlyMap<string, { shape: string; load: number }>>(new Map());
  const songRef = useLatest(song), loadsRef = useLatest(loads);
  const shape = on ? song.tracks.filter(t => !t.off).map(t => `${t.id}=${patchShape(t.instrument)}`).join(';') : '';
  useEffect(() => {
    if (!shape) return;
    let live = true;
    const timer = window.setTimeout(async () => {
      for (const t of songRef.current.tracks) {
        const now = patchShape(t.instrument);
        if (t.off || loadsRef.current.get(t.id)?.shape === now) continue;
        await loadTiming.ready();
        if (!live) return;
        try {
          const load = await measureLoad(enginePatch(t.instrument), sampleRate);
          setLoads(m => new Map(m).set(t.id, { shape: now, load }));
        } catch { return; /* the browser cannot render offline */ }
      }
    }, SETTLE_MS);
    return () => { live = false; window.clearTimeout(timer); };
  }, [shape, sampleRate, songRef, loadsRef]);
  return new Map(on ? song.tracks.flatMap(t => { const l = loads.get(t.id); return l && !t.off ? [[t.id, l.load]] : []; }) : []);
}
