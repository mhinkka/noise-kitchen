// The hits of the recordings in the editor, while they are wanted: found in a worker the first time, how many of them show, and cutting at them.
import { useEffect, useMemo, useState } from 'react';
import { onSampleSounds } from '../../audio/samples';
import { soundAnalysis } from '../../audio/soundAnalysis';
import type { AudioClip } from '../../core/audioClips';
import { hitPlaces, hitsAt } from '../../core/hits';
import type { Hit } from '../../core/onsets';
import type { Song } from '../../core/song';
import { keptText, useLeft } from '../viewMemory';

/** What the controls and the marks need. */
export interface Hits {
  on: boolean; setOn(on: boolean): void;
  /** How many show: 0 for only the strongest, 1 for all. */
  share: number; setShare(share: number): void;
  /** Whether some recording is still being listened to. */
  busy: boolean;
  /** Where each piece can be cut, by its id; empty while they do not show. */
  places: ReadonlyMap<string, readonly number[]>;
  /** As many of the hits of a sample as would show, or undefined while they are not known. */
  known(sample: string): readonly Hit[] | undefined;
}

/** How many show at first. */
const SHARE = 0.7;

/** The hits of these pieces. ctx: for decoding; able: whether they can be cut at all; wanted: finds the hits also while they do not show. */
export function useHits(ctx: BaseAudioContext, pieces: readonly AudioClip[], song: Song, able: boolean, wanted: boolean): Hits {
  // As before the page was loaded again
  const [left] = useState(() => keptText('recording hits')), [wants, setOn] = useState(left !== undefined), on = wants && able;
  const [share, setShare] = useState(() => { const s = Number(left ?? SHARE); return s >= 0 && s <= 1 ? s : SHARE; });
  useLeft('recording hits', wants ? String(share) : null);
  /** By sample id; null for one that is not in this browser. */
  const [found, setFound] = useState<ReadonlyMap<string, readonly Hit[] | null>>(new Map());
  const ids = [...new Set(pieces.map(c => c.audio.sample))].sort().join('\n');
  useEffect(() => onSampleSounds(ids => setFound(f => new Map([...f].filter(([id]) => !ids.has(id))))), []);
  useEffect(() => {
    if (!(on || wanted) || !ids) return;
    let gone = false;
    for (const id of ids.split('\n')) {
      if (found.has(id)) continue;
      void soundAnalysis.hits(ctx, id).catch(() => null).then(hits => { if (!gone) setFound(f => (f.has(id) ? f : new Map([...f, [id, hits]]))); });
    }
    return () => { gone = true; };
  }, [on, wanted, ids, ctx, found]);
  const known = (sample: string) => { const hits = found.get(sample); return hits === undefined ? undefined : hitsAt(hits ?? [], share); };
  const places = useMemo(() => new Map(!on ? [] : pieces.map(c => [c.id, hitPlaces(c, song, hitsAt(found.get(c.audio.sample) ?? [], share)).map(p => p.beat)] as const)), [on, pieces, song, found, share]);
  return { on, setOn, share, setShare, busy: on && !!ids && ids.split('\n').some(id => !found.has(id)), places, known };
}
