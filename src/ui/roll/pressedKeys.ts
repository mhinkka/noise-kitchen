// Which keys of the piano roll are down: those of the notes held by hand, however they are played, and those the song plays now.
import { useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../audio/Engine';
import { useRaf } from '../hooks';

/** Tells of each pitch whether it sounds on a track now, by hand or from its clips. */
export function usePressedKeys(engine: Engine, trackId: string): (pitch: number) => boolean {
  const held = useSyncExternalStore(engine.held.subscribe, () => engine.held.of(trackId));
  // As text, so that a frame in which nothing changed draws nothing
  const [played, setPlayed] = useState('');
  useRaf(() => setPlayed(engine.transport.pitchesNow(trackId).join()), true);
  const playing = new Set(played.split(','));
  return pitch => held.has(pitch) || playing.has(String(pitch));
}
