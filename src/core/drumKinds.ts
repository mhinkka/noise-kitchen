// The kinds of drums in General MIDI's drum map, and the order that KIT and its Drum sounds window show the drums in: by kind, and by name within one. See decision 237.
import { gmDrumName } from './generalMidi';

/** A kind of drums, by their notes. */
export type MainKind = 'kick' | 'snare' | 'hat' | 'tom' | 'cymbal';

/** The kinds that a drum set is made of, in their order. */
export const MAIN_KINDS: Readonly<Record<MainKind, readonly number[]>> = {
  kick: [35, 36],
  snare: [37, 38, 39, 40], // with side stick and clap
  hat: [42, 44, 46],
  tom: [41, 43, 45, 47, 48, 50],
  cymbal: [49, 51, 52, 53, 55, 57, 59],
};

/** The percussion, each instrument a kind of its own, in the order of their names, so that high and low ones stay together. */
const PERCUSSION: readonly (readonly number[])[] = [
  [67, 68], // agogos
  [60, 61], // bongos
  [69], // cabasa
  [75], // claves
  [62, 63, 64], // congas
  [56], // cowbell
  [78, 79], // cuicas
  [73, 74], // guiros
  [70], // maracas
  [54], // tambourine
  [65, 66], // timbales
  [80, 81], // triangles
  [58], // vibraslap
  [71, 72], // whistles
  [76, 77], // wood blocks
];

const byName = new Intl.Collator('en').compare;

/** Every drum, by its kind and then by its name. */
export const DRUMS_BY_KIND: readonly number[] = [...Object.values(MAIN_KINDS), ...PERCUSSION]
  .flatMap(kind => [...kind].sort((a, b) => byName(gmDrumName(a) ?? '', gmDrumName(b) ?? '')));
