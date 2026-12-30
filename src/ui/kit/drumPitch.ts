// Which note the drums of a KIT are heard at, for the Tune knobs of its window: that of the instrument or the sample put on a drum, or of the drum itself.
import { KitDsp } from '../../audio/kitDsp';
import { noteOf } from '../../core/analysis/scale';
import { heardDrum } from '../../core/kitSounds';
import type { KitSounds } from '../../core/types';
import { zoneFacts } from '../multi/loadZones';

let kit: KitDsp | undefined;

/** The note a drum is heard at while its own Tune knob is at 0, as MIDI counts and with decimals, or undefined where it has no clear one. tune: that of the whole kit; missing: its sample is not in this browser. */
export function drumPitch(sounds: KitSounds | undefined, note: number, tune: number, missing: boolean): number | undefined {
  const { sample, made } = sounds?.[note] ?? {}, own = () => { const f = (kit ??= new KitDsp(48000)).frequencyOf(heardDrum(sounds, note)); return f && noteOf(f); };
  const at = !sample || missing ? own() : made?.pitch ?? zoneFacts(sample).root;
  return at === undefined ? undefined : at + tune;
}
