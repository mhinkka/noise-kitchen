// The instrument that plays a sample of a tracker module: KEYS into MULTI into AUDIO. Pure rules.
import { buildPatch, makeModule } from '../patch';
import type { Patch } from '../types';
import { ROOT, type TrackerSample } from './module';

/** The fewest voices KEYS sends on one cable; more need its button for eight. */
const FEW_VOICES = 4;
/** How long a note takes to fade once it ends, in seconds: a tracker cuts it at once. */
const CUT = 0.005;

/** id: the one the sample is stored under; voices: the most notes at once; offsets: whether the modulation says where in the sample notes start. */
export function trackerInstrument(s: TrackerSample, id: string, { name, voices, offsets }: { name: string; voices: number; offsets: boolean }): Patch {
  const modules = [
    // Without vibrato, as the modulation is not meant for that here
    makeModule('keys', 'keys', { v8: voices > FEW_VOICES ? 1 : 0, vib: 0 }),
    { ...makeModule('multi', 'multi', { rel: CUT, level: 1 }), multi: { zones: [{ sample: id, low: 0, high: 127, root: ROOT, cents: s.cents, gain: 1, pan: 0, ...(s.loop ? { loop: s.loop } : {}) }] } },
    makeModule('audio', 'out'),
  ];
  const wires: [string, string, string, string, number][] = [['keys', 'pv', 'multi', 'voct', 0], ['keys', 'pg', 'multi', 'gate', 1], ['keys', 'pvel', 'multi', 'vel', 2],
    ['multi', 'l', 'out', 'l', 3], ['multi', 'r', 'out', 'r', 4], ...(offsets ? [['keys', 'mod', 'multi', 'start', 5] as [string, string, string, string, number]] : [])];
  return { ...buildPatch(modules, wires), name, desc: 'A sample of a tracker module, played by MULTI. Turn up **Release** for notes that fade gently, or add more samples for other keys.' };
}
