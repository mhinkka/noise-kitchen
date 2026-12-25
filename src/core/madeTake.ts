// Making the sound of a recording that does not play as it was recorded: turned round, then stretched to the tempo (core/stretch.ts), and moved to
// another pitch. For the pitch it is stretched further than asked and then read faster, or less and read slower, so that it lasts as long as
// before. Pure rules: whole recordings at a time, in a worker (audio/stretchWorker.ts), not for the audio thread. See decision 128.
import type { Fitted } from './audioTime';
import { stretch } from './stretch';

/** What is asked for: a recording, or only the part of it that is needed, with how to make its sound. */
export type TakeJob = Pick<Fitted, 'map' | 'secs' | 'semis' | 'back'> & { channels: readonly Float32Array[]; rate: number };

/** How many times as fast a sound goes that is so many semitones higher. */
export const ratioOf = (semis: number) => 2 ** (semis / 12);

/** Samples weighed at each side of a place, at the pitch the sound has, and places between two samples that weights are worked out for. */
const HALF = 16, PHASES = 512;
/** How much of the highest pitches a sound can hold is let through where it is read faster: the rest would fold back as noise. */
const ROOM = 0.94;

/** The weights by how far a sample is from the place, in steps of 1/PHASES, one side only (a sinc in a Blackman window). reach: how far they go, in samples. */
function weights(cut: number, reach: number): Float32Array {
  return Float32Array.from({ length: reach * PHASES + 2 }, (_, i) => {
    const d = i / PHASES, x = Math.PI * cut * d, w = Math.min(1, d / reach);
    return cut * (x ? Math.sin(x) / x : 1) * (0.42 + 0.5 * Math.cos(Math.PI * w) + 0.08 * Math.cos(2 * Math.PI * w));
  });
}

/** A sound read `ratio` times as fast, `length` samples of it. */
export function readFaster(x: Float32Array, ratio: number, length: number): Float32Array {
  const cut = ratio > 1 ? ROOM / ratio : 1, reach = Math.ceil(HALF / cut), table = weights(cut, reach), out = new Float32Array(length);
  for (let o = 0; o < length; o++) {
    const at = o * ratio, from = Math.max(0, Math.floor(at) - reach + 1), to = Math.min(x.length - 1, Math.floor(at) + reach);
    let sum = 0;
    for (let i = from; i <= to; i++) sum += x[i] * table[Math.round(Math.abs(i - at) * PHASES)];
    out[o] = sum;
  }
  return out;
}

/** The sound asked for: a channel for each there was. */
export function makeTake({ channels, rate, map, secs, semis = 0, back }: TakeJob): Float32Array[] {
  const turned = back ? channels.map(c => c.slice().reverse()) : channels;
  if (!semis) return stretch(turned, rate, map, secs);
  const ratio = ratioOf(semis), length = Math.max(0, Math.round(secs * rate));
  return stretch(turned, rate, map.map(([from, to]) => [from, to * ratio] as const), secs * ratio).map(c => readFaster(c, ratio, length));
}
