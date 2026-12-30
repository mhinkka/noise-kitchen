// What the drums of a KIT play, as the assistant is told of it.
import { drumName } from '../rollRows';
import type { DrumSound, KitSounds } from '../types';
import { panText, pct, pitchText, type NameOfSample } from './songReader';

/** The drums of a KIT that differ from the usual, as setDrum takes them. */
export function kitText(kit: KitSounds, nameOf: NameOfSample): Record<string, unknown> {
  const told = ({ drum, sample, made, tune, decay, gain, pan }: DrumSound) => ({
    ...(drum === undefined ? {} : { plays: `the sound of ${drumName(drum)} (${drum})` }),
    ...(sample ? { plays: { sample, name: nameOf(sample) ?? 'not known here', ...(made ? { recordedFrom: `${made.name} at ${pitchText(made.pitch)}` } : {}) } } : {}),
    ...(tune === undefined ? {} : { tune }), ...(decay === undefined ? {} : { decay }), ...(gain === undefined ? {} : { volume: pct(gain) }), ...(pan === undefined ? {} : { pan: `${panText(pan)} of its usual place` }),
  });
  return Object.fromEntries(Object.entries(kit).map(([d, s]) => [`${drumName(Number(d))} (${d})`, told(s)]));
}
