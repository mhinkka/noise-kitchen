// Which keys of the piano roll are down: those of the notes held by hand, however they are played, and those the song plays now.
import { useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { useSoundingPitches } from '../soundingPitches';

/** Tells of each pitch whether it sounds on a track now, by hand or from its clips. */
export function usePressedKeys(engine: Engine, trackId: string): (pitch: number) => boolean {
  const held = useSyncExternalStore(engine.held.subscribe, () => engine.held.of(trackId));
  const playing = useSoundingPitches(() => engine.transport.pitchesNow(trackId));
  return pitch => held.has(pitch) || playing.has(pitch);
}
