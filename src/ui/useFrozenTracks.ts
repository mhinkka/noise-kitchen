// Joins the recordings of frozen tracks (audio/frozenTracks.ts) to the app: has them made for the song at hand, and says which play now.
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../audio/Engine';
import type { FrozenSound } from '../audio/frozenPlayer';
import { FrozenStore } from '../audio/frozenStore';
import { FrozenTracks } from '../audio/frozenTracks';
import { KeptValues } from '../audio/keptValues';
import { renderFrozen } from '../audio/offline';
import { onSampleSounds } from '../audio/samples';
import { BUILD } from '../buildInfo';
import type { Song } from '../core/song';

/** The frozen tracks of the song, and the recordings that play now in place of instruments, by track. */
export interface FrozenView { tracks: FrozenTracks; playing: ReadonlyMap<string, FrozenSound> }

/** live: tracks played by hand, whose instruments are needed even if they are frozen. */
export function useFrozenTracks(engine: Engine, song: Song, live: readonly (string | null | undefined)[]): FrozenView {
  const [tracks] = useState(() => new FrozenTracks({
    render: (part, onProgress, cancelled) => renderFrozen(part, { sampleRate: engine.ctx.sampleRate, onProgress, cancelled }),
    store: new FrozenStore(new KeptValues('modsynth-frozen', 'sounds')), version: `${BUILD.commit} ${BUILD.time}`,
  }));
  const ready = useSyncExternalStore(tracks.subscribe, tracks.version);
  useEffect(() => tracks.want(song), [tracks, song]);
  useEffect(() => onSampleSounds(ids => tracks.samplesChanged(ids)), [tracks]);
  const by = live.filter(Boolean).join();
  const playing = useMemo(() => {
    void ready; // what is ready is asked again whenever that changes
    const hands = by.split(',');
    return new Map([...tracks.soundsFor(song)].filter(([id]) => !hands.includes(id)));
  }, [tracks, song, by, ready]);
  return useMemo(() => ({ tracks, playing }), [tracks, playing]);
}
