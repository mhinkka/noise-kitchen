// The pads of a known MIDI controller launch while the grid shows: those of the first bank the scenes, those of the second the clips of the track on
// show. Otherwise, or with Pads launch off, they play drums (ui/padInput.tsx). Draws nothing.
import { useEffect, useRef } from 'react';
import type { Engine } from '../../audio/Engine';
import { isNoteOff, isNoteOn } from '../../core/midiMessage';
import { padPlace } from '../../core/launchPads';
import { scenesOf } from '../../core/launchGrid';
import type { Song } from '../../core/song';
import { useLatest } from '../hooks';
import { midiPorts } from '../midi';
import { getSettings, type Settings } from '../settings';
import { launchScene } from './useLaunch';

/** Whether the pads launch now, rather than play drums. */
export const padsLaunchNow = ({ launch, mixer, padsLaunch, view }: Settings) => launch && !mixer && padsLaunch && view !== 'instrument';

/** shown: the track on show; launch: a press on a place of the grid. */
export function LaunchPads({ engine, song, shown, launch }: { engine: Engine; song: Song; shown: string; launch(trackId: string, sceneId: string): void }) {
  const latest = useLatest({ song, shown, launch }), down = useRef(new Set<number>());
  useEffect(() => midiPorts.claim((d, device) => {
    const pad = device.isPad(d) ? device.pads.indexOf(d[1]) : -1;
    if (pad < 0) return false;
    // A pad let go belongs to whom it was struck for
    if (isNoteOff(d)) return down.current.delete(pad);
    if (down.current.has(pad)) return true; // pressed harder meanwhile
    if (!isNoteOn(d) || !padsLaunchNow(getSettings())) return false;
    down.current.add(pad);
    const { song: s, shown: id, launch: press } = latest.current, { bank, index } = padPlace(pad), scene = scenesOf(s)[index];
    if (scene) { if (bank) press(id, scene.id); else launchScene(engine, scene.id); }
    return true;
  }), [engine, latest]);
  return null;
}
