// The instrument that plays an instrument of a tracker module, of one sample or several: KEYS into MULTI into AUDIO. Pure rules.
import { sanitizeEnvelope, type Envelope } from '../envelope';
import type { Multi } from '../multi';
import { clamp } from '../params';
import { buildPatch, makeModule } from '../patch';
import type { Patch } from '../types';
import { ROOT, type TrackerInstrument, type TrackerModule } from './module';

/** The fewest voices KEYS sends on one cable; more need its button for eight. */
const FEW_VOICES = 4;
/** How long a note takes to fade once it ends, in seconds, where a tracker cuts it at once. */
const CUT = 0.005;
/** The longest fade that Release has, in seconds, and its top, where there is none. */
const LONGEST_FADE = 19, NO_FADE = 20;

/** An envelope counted in ticks, in seconds. */
const inSeconds = (e: Envelope, secs: number, low: number) => sanitizeEnvelope({ ...e, points: e.points.map(([t, v]) => [Math.round(t * secs * 1e4) / 1e4, Math.round(v * 1e4) / 1e4]) }, low, 1);

/** What a track needs of its instrument. voices: the most notes at once; offsets: whether the modulation says where in the sample notes start; rings: whether its notes ring on once they are let go. */
export interface TrackNeeds { name: string; voices: number; offsets: boolean; rings: boolean }

/** ids: the ids the samples are stored under, by their number; tick: how long a tick of the envelopes takes, in seconds. */
export function trackerInstrument(m: TrackerModule, ins: TrackerInstrument, ids: ReadonlyMap<number, string>, tick: number, { name, voices, offsets, rings }: TrackNeeds): Patch {
  const vol = ins.vol && inSeconds(ins.vol, tick, 0), pan = ins.pan && inSeconds(ins.pan, tick, -1);
  const multi: Multi = {
    zones: ins.zones.map(({ sample, low, high }) => { const s = m.samples[sample]; return { sample: ids.get(sample) ?? '', low, high, root: s.root ?? ROOT, cents: s.cents, gain: 1, pan: 0, ...(s.loop ? { loop: s.loop } : {}) }; }),
    ...(vol ? { vol } : {}), ...(pan ? { pan } : {}),
  };
  const modules = [
    // Without vibrato, as the modulation is not meant for that here
    makeModule('keys', 'keys', { v8: voices > FEW_VOICES ? 1 : 0, vib: 0 }),
    { ...makeModule('multi', 'multi', { rel: rings ? (ins.fade ? clamp(ins.fade * tick, CUT, LONGEST_FADE) : NO_FADE) : CUT, level: 1 }), multi },
    makeModule('audio', 'out'),
  ];
  const wires: [string, string, string, string, number][] = [['keys', 'pv', 'multi', 'voct', 0], ['keys', 'pg', 'multi', 'gate', 1], ['keys', 'pvel', 'multi', 'vel', 2],
    ['multi', 'l', 'out', 'l', 3], ['multi', 'r', 'out', 'r', 4], ...(offsets ? [['keys', 'mod', 'multi', 'start', 5] as [string, string, string, string, number]] : [])];
  const one = ins.zones.length === 1;
  return {
    ...buildPatch(modules, wires), name,
    desc: `${one ? 'A sample' : 'Samples'} of a tracker module, played by MULTI. Turn up **Release** for notes that fade gently, or add more samples for other keys.`,
  };
}
