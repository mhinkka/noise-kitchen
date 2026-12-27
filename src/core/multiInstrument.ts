// The instrument made around samples of a recording: KEYS into MULTI into AUDIO. Slicing to keys (slices.ts) and the sounds that stand alone (recordedSounds.ts) use it.
import type { Multi } from './multi';
import { buildPatch, makeModule } from './patch';
import type { Patch } from './types';

/** Makes it. rel: MULTI's release, in seconds; vol: AUDIO's volume, all the way up if left out. */
export function multiInstrument(multi: Multi, { name, desc, rel, vol = 1 }: { name: string; desc: string; rel: number; vol?: number }): Patch {
  const modules = [makeModule('keys', 'keys', { vib: 0 }), { ...makeModule('multi', 'multi', { level: 1, rel }), multi }, makeModule('audio', 'out', { vol })];
  return { ...buildPatch(modules, [['keys', 'pv', 'multi', 'voct', 0], ['keys', 'pg', 'multi', 'gate', 1], ['keys', 'pvel', 'multi', 'vel', 2], ['multi', 'l', 'out', 'l', 3], ['multi', 'r', 'out', 'r', 4]]), name, desc };
}
