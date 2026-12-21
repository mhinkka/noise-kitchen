// The pads of a MIDI controller play the drums of the song, while its keys play the instrument on show. Draws nothing.
import { useEffect, useMemo, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { TrackPlayer } from '../audio/trackPlayer';
import { isNoteOff, isNoteOn } from '../core/midiMessage';
import { padTrack } from '../core/padRoute';
import type { Song } from '../core/song';
import { useLatest } from './hooks';
import { midiPorts } from './midi';
import { getSettings } from './settings';

/** Takes the messages of pads for the track with the drum kit, if there is one. shown: the track on show. */
export function PadInput({ engine, song, shown }: { engine: Engine; song: Song; shown: string }) {
  const [player] = useState(() => new TrackPlayer(engine, 'live'));
  // Looked up when a pad is struck, once for each song: the song changes at every step of a knob
  const drums = useMemo(() => {
    let found: { id?: string } | undefined;
    return () => (found ??= { id: padTrack(song, shown) }).id;
  }, [song, shown]);
  const latest = useLatest(drums);
  useEffect(() => {
    const stop = midiPorts.claim((d, device) => {
      if (!device.isPad(d)) return false;
      // Let go of where it was struck, whatever has changed since
      if (isNoteOff(d)) return player.off(d[1]);
      const id = getSettings().padDrums ? latest.current() : undefined;
      if (!id) return false;
      if (isNoteOn(d)) player.on(id, d[1], d[2] / 127);
      return true;
    });
    return () => { stop(); player.allOff(); };
  }, [player, latest]);
  return null;
}
