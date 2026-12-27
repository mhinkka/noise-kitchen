// The pads of a MIDI controller play the drums of the song, while its keys play the instrument on show. Draws nothing.
import { useEffect, useMemo, useState } from 'react';
import type { Engine } from '../audio/Engine';
import { PadPlayer } from '../audio/padPlayer';
import { TrackPlayer } from '../audio/trackPlayer';
import { isNoteOff, isNoteOn } from '../core/midiMessage';
import { drumOfPad, type Pads } from '../core/padMap';
import { padTrack } from '../core/padRoute';
import type { Song } from '../core/song';
import { useLatest } from './hooks';
import { midiPorts } from './midi';
import { getSettings } from './settings';

/** Takes the messages of pads for the track with the drum kit, if there is one. shown: the track on show. */
export function PadInput({ engine, song, shown }: { engine: Engine; song: Song; shown: string }) {
  const [player] = useState(() => new PadPlayer(new TrackPlayer(engine, 'live')));
  // Which track, and what its pads play. Looked up when a pad is struck, once for each song: the song changes at every step of a knob
  const drums = useMemo(() => {
    let found: { id?: string; pads?: Pads } | undefined;
    const look = (id = padTrack(song, shown)) => ({ id, pads: song.tracks.find(t => t.id === id)?.instrument.drums?.pads });
    return () => (found ??= look());
  }, [song, shown]);
  const latest = useLatest(drums);
  useEffect(() => {
    const stop = midiPorts.claim((d, device) => {
      if (!device.isPad(d)) return false;
      const pad = `${device.port}:${d[1]}`;
      // Let go of where it was struck, whatever has changed since
      if (isNoteOff(d)) return player.letGo(pad);
      const to = getSettings().padDrums ? latest.current() : undefined;
      if (!to?.id) return false;
      if (isNoteOn(d)) player.strike(pad, to.id, drumOfPad(to.pads, device.padPlace(d[1]), d[1]), d[2] / 127);
      return true;
    });
    return () => { stop(); player.allOff(); };
  }, [player, latest]);
  return null;
}
