// The keys of a MIDI keyboard for a track whose instrument has no module on the rack that hears them: one played through TRACK IN, or with its
// KEYS inside a sub-patch. So the keys always play, as the pads do (padInput.tsx). Draws nothing.
import { useEffect, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { TrackPlayer } from '../audio/trackPlayer';
import { CC, isAllNotesOff, isNoteOff, isNoteOn, midiKind, MIDI } from '../core/midiMessage';
import { panelHears } from './liveNotes';
import { useMidiInput } from './midi';

/** Plays a track's instrument from the MIDI keyboards, unless a panel on the rack does. ask: whether the browser may ask for access to them now. */
export function MidiKeysInput({ engine, trackId, ask }: { engine: Engine; trackId: string; ask: boolean }) {
  const [player] = useState(() => new TrackPlayer(engine, 'live'));
  useEffect(() => () => player.rest(), [player, trackId]);

  useMidiInput(d => {
    const pedal = midiKind(d) === MIDI.control && d[1] === CC.sustain;
    // What was started here also ends here, even if a panel has taken over
    if (isNoteOff(d)) player.off(d[1]);
    else if (pedal && d[2] < 64) player.sustain(trackId, false);
    else if (isAllNotesOff(d)) { player.allOff(); player.sustain(trackId, false); }
    else if (panelHears('midi')) return;
    else if (isNoteOn(d)) player.on(trackId, d[1], d[2] / 127);
    else if (pedal) player.sustain(trackId, true);
    else player.wheels(trackId, d);
  }, ask);
  return null;
}
