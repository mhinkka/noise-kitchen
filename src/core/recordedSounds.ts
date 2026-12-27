// Instruments made of the sounds of a recording that stand alone (analysis/aloneHeard.ts): what each sound is called and said to be, how it is kept, and the MULTI
// that plays them. Pure rules. See decision 165.
import { CLEAR_DRUM, CLEAR_NOTE, type AloneMoment, type AloneSound } from './analysis/aloneHeard';
import { addZone, EMPTY_MULTI, tunedTo, type Multi } from './multi';
import { multiInstrument } from './multiInstrument';
import { pitchName, type SongKey } from './scales';
import type { Patch } from './types';
import { writeWav } from './wavFile';

/** The parts that can be played by sounds of the recording. Chords cannot, as a sample of one is always that chord. */
export const SAMPLED = ['drums', 'bass', 'lead'] as const;
export type SampledPart = (typeof SAMPLED)[number];
/** Whether a part is one of them. */
export const canBeSampled = (part: string): part is SampledPart => (SAMPLED as readonly string[]).includes(part);

/** What the drums are called, by the notes that play them. */
const DRUMS: Readonly<Record<number, string>> = { 36: 'Kick', 38: 'Snare or clap', 42: 'Closed hi-hat', 46: 'Open hi-hat' };
/** What one sound is called. */
export const soundName = (part: SampledPart, { pitch }: AloneSound, key?: SongKey) => (part === 'drums' ? DRUMS[pitch] : pitchName(pitch, key));

/** Whether a moment stands alone, so that hardly anything else is in it. */
export const standsAlone = (part: SampledPart, { clear }: AloneMoment) => clear >= (part === 'drums' ? CLEAR_DRUM : CLEAR_NOTE);

/** A sound with the moment chosen for it. */
export interface ChosenSound { pitch: number; moment: AloneMoment }
/** The sounds as they are chosen. picks: which moment of each is, by its pitch; the clearest if left out. */
export const chosenSounds = (sounds: readonly AloneSound[], picks: Readonly<Record<number, number>> = {}): ChosenSound[] => sounds.map(s => ({ pitch: s.pitch, moment: s.moments[(picks[s.pitch] ?? 0) % s.moments.length] }));

/** What is said of all sounds of a part. */
export function soundsAbout(part: SampledPart, chosen: readonly ChosenSound[]): string {
  const alone = chosen.filter(c => standsAlone(part, c.moment)).length;
  return alone === chosen.length ? 'Each is heard nearly alone in the recording. Listen to them first.'
    : alone ? 'Some are never heard alone, so traces of other instruments are in them. Listen to them first.'
      : 'None of them is ever heard alone, so other instruments are in all of them. The built-in instrument may sound better.';
}

/** A sound as a WAV file, with its note and loop. */
export const soundFile = ({ pitch, moment: { channels, note, loop } }: ChosenSound, rate: number): ArrayBuffer =>
  writeWav(channels.map(c => Int16Array.from(c, v => Math.round(Math.max(-1, Math.min(1, v)) * 32767))), rate, { loop, root: note === undefined ? pitch : tunedTo(note).root });

/** How long drums ring after their short notes, and how fast a note of a line ends, in seconds. */
const RINGS = 1, ENDS = 0.06;

/** The instrument that plays the sounds chosen, whose samples are given in their order. Each is as loud beside the others as in the recording. */
export function soundsInstrument(part: SampledPart, name: string, chosen: readonly ChosenSound[], samples: readonly string[]): Patch {
  const loud = chosen.map(({ moment: m }) => m.peak / Math.max(0.1, m.vel)), most = Math.max(...loud), drums = part === 'drums';
  let multi: Multi = EMPTY_MULTI;
  // From low to high, so that the place of a zone is that of its sound
  chosen.forEach(({ pitch, moment: { note, loop } }, i) => { multi = addZone(multi, { sample: samples[i], root: pitch, loop }).multi; multi = { ...multi, zones: multi.zones.map((z, k) => (k === i ? { ...z, ...(note === undefined ? {} : tunedTo(note)), gain: loud[i] / most } : z)) }; });
  // A drum has its own key only, but for the two hi-hats: where one was not heard, the other plays for it
  if (drums) {
    const has = new Set(chosen.map(c => c.pitch));
    multi = { zones: multi.zones.map(z => (z.root === 42 && !has.has(46) ? { ...z, low: 42, high: 46 } : z.root === 46 && !has.has(42) ? { ...z, low: 42, high: 46 } : { ...z, low: z.root, high: z.root })) };
  }
  return multiInstrument(multi, { name, rel: drums ? RINGS : ENDS, vol: 0.8, desc: `${drums ? 'Drums' : 'Notes'} cut out of a recording at the moments where they are heard with the least of everything else. Traces of other instruments may be in them.` });
}
