// Sends the song's tempo to the MIDI devices that want it (see audio/midiClock.ts).
import { useEffect } from 'react';
import type { Engine } from '../audio/Engine';
import { midiPorts, useMidiStatus } from './midi';

/** Gives the engine's clock somewhere to go while a port is on for it. */
export function useMidiClock({ midiClock }: Engine) {
  const wanted = useMidiStatus().outs.some(p => p.on);
  useEffect(() => {
    midiClock.sendTo(wanted ? midiPorts.send : undefined);
    return () => midiClock.sendTo(undefined);
  }, [midiClock, wanted]);
}
