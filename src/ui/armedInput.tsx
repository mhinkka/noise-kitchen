// The computer keyboard for an armed track, or the one open in the piano roll, whose instrument has no keyboard of its own on the rack, such
// as one played through TRACK IN, or with its KEYS inside a sub-patch. MIDI keyboards are in midiKeysInput.tsx. Draws nothing.
import { useEffect, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { TrackPlayer } from '../audio/trackPlayer';
import { clamp } from '../core/params';
import { useComputerKeys } from './computerKeys';
import { panelHears } from './liveNotes';

/** The note of the A key, C4, and the velocity of the computer keys. */
const BASE = 60, KEY_VEL = 0.8;

/** Plays a track's instrument from the computer keyboard, unless a panel on the rack does. */
export function ArmedInput({ engine, trackId }: { engine: Engine; trackId: string }) {
  const [player] = useState(() => new TrackPlayer(engine, 'live'));
  const [octave, setOctave] = useState(0);
  useEffect(() => () => player.rest(), [player, trackId]);

  useComputerKeys(BASE + octave * 12, n => { if (!panelHears('keys')) player.on(trackId, n, KEY_VEL); }, n => player.off(n),
    d => { if (!panelHears('keys')) setOctave(o => clamp(o + d, -3, 3)); }, () => !panelHears('keys'), trackId);
  return null;
}
