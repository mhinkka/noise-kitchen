// The computer keyboard and MIDI for an armed track, or the one open in the piano roll, whose instrument has no keyboard of its own on the rack, such
// as one played through TRACK IN, or with its KEYS inside a sub-patch. Draws nothing.
import { useEffect, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { TrackPlayer } from '../audio/trackPlayer';
import { clamp } from '../core/params';
import { useComputerKeys } from './computerKeys';
import { panelHears } from './liveNotes';
import { useMidiInput } from './midi';

/** The note of the A key, C4, and the velocity of the computer keys. */
const BASE = 60, KEY_VEL = 0.8;

/** Plays a track's instrument from the keyboards, unless a panel on the rack does. */
export function ArmedInput({ engine, trackId }: { engine: Engine; trackId: string }) {
  const [player] = useState(() => new TrackPlayer(engine, 'live'));
  const [octave, setOctave] = useState(0);
  useEffect(() => () => player.allOff(), [player, trackId]);

  useComputerKeys(BASE + octave * 12, n => { if (!panelHears('keys')) player.on(trackId, n, KEY_VEL); }, n => player.off(n),
    d => { if (!panelHears('keys')) setOctave(o => clamp(o + d, -3, 3)); });
  useMidiInput(d => {
    const cmd = d[0] & 0xf0;
    if (cmd === 0x90 && d[2] > 0) { if (!panelHears('midi')) player.on(trackId, d[1], d[2] / 127); }
    else if (cmd === 0x80 || cmd === 0x90) player.off(d[1]);
    else if (cmd === 0xb0 && (d[1] === 123 || d[1] === 120)) player.allOff();
  });
  return null;
}
