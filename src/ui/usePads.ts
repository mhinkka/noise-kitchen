// What the drum editor and KIT know of the pads of a MIDI controller: which device they are on, whether to show them, which drums they play, and choosing a
// pad by striking it.
import { createContext, useContext, useEffect, useMemo } from 'react';
import { MidiDevice } from '../core/midiDevices';
import { isNoteOff, isNoteOn } from '../core/midiMessage';
import { padsOf } from '../core/padMap';
import type { DrumLayout } from '../core/types';
import { SeenDevices } from './controller/seenDevices';
import { useLatest } from './hooks';
import { padsLaunchNow } from './launch/launchPads';
import { midiPorts, useControllerDevice, usePlayedDevice } from './midi';
import { useSettings } from './settings';

/** How the drums of the instrument on show are laid out, for a panel deep in its rack. */
export const DrumLayoutContext = createContext<DrumLayout | undefined>(undefined);

/** Stands for the pads while no controller is there. */
const ANY = new MidiDevice('');

/** The pads as the drum editor shows them. device: whose they are; there: whether it is connected; shown: whether there is reason to show pads at all; launching: whether they start clips now; off: whether they were set not to play drums. */
export interface PadsNow { device: MidiDevice; there: boolean; shown: boolean; launching: boolean; off: boolean }

/** The pads now. layout: what is chosen in the instrument. */
export function usePads(layout: DrumLayout | undefined): PadsNow {
  const withPads = useControllerDevice(d => d.hasPads), played = usePlayedDevice(), settings = useSettings();
  const device = withPads ?? played, seen = useMemo(() => new SeenDevices().any, []);
  return { device: device ?? ANY, there: !!device, shown: !!device || seen || !!layout?.pads, launching: !!withPads?.pads.length && padsLaunchNow(settings), off: !settings.padDrums };
}

/** The names of the pads that play each of these drums, as those of a MiniLab “A3”. Of a device that may have no pads, only once pads are chosen. */
export function usePadNames({ device, launching, off }: PadsNow, layout: DrumLayout | undefined, drums: readonly number[]): ReadonlyMap<number, string> {
  const pads = layout?.pads, show = !launching && !off && (device.hasPads || !!pads);
  return useMemo(() => new Map(show ? drums.flatMap(d => {
    const names = padsOf(pads, d, device.padNotes).map(p => device.padName(p));
    return names.length ? [[d, names.join(' ')] as const] : [];
  }) : []), [show, pads, drums, device]);
}

/** The same for the panel of a module: by the layout of the instrument it is in. */
export function usePanelPads(drums: readonly number[]): ReadonlyMap<number, string> {
  const layout = useContext(DrumLayoutContext);
  return usePadNames(usePads(layout), layout, drums);
}

/** Tells of the next pads struck, by their places, instead of letting them play, while on. */
export function useStruckPad(on: boolean, tell: (place: number, device: MidiDevice) => void) {
  const latest = useLatest(tell);
  useEffect(() => {
    if (!on) return;
    const taken = new Set<number>();
    return midiPorts.claim((d, device) => {
      if (!device.isPad(d)) return false;
      if (isNoteOff(d)) return taken.delete(d[1]);
      const place = device.padPlace(d[1]);
      if (place < 0) return false;
      if (isNoteOn(d)) { taken.add(d[1]); latest.current(place, device); }
      return true;
    }, true);
  }, [on, latest]);
}
