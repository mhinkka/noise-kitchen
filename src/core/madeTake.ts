// Making the sound of a recording that does not play as it was recorded: turned round, then stretched to the tempo (core/stretch.ts), and moved to
// another pitch. For the pitch it is stretched further than asked and then read faster, or less and read slower, so that it lasts as long as
// before. Where the pitch bends along the way, both change with it (core/pitchPath.ts). Pure rules: whole recordings at a time, in a worker (audio/stretchWorker.ts), not for the audio thread. See decision 128.
import type { Fitted } from './audioTime';
import { PitchPath, ratioOf } from './pitchPath';
import { stretch } from './stretch';
import type { TakeLine } from './takeLines';

/** What is asked for: a recording, or only the part of it that is needed, with how to make its sound. bends: how much higher it is along the way, in semitones by seconds of what is given, turned round if it is. */
export type TakeJob = Pick<Fitted, 'map' | 'secs' | 'semis' | 'back'> & { channels: readonly Float32Array[]; rate: number; bends?: TakeLine };

/** Samples weighed at each side of a place, at the pitch the sound has, and places between two samples that weights are worked out for. */
const HALF = 16, PHASES = 512;
/** How much of the highest pitches a sound can hold is let through where it is read faster: the rest would fold back as noise. */
const ROOM = 0.94;

/** The weights by how far a sample is from the place, in steps of 1/PHASES, one side only (a sinc in a Blackman window), for a sound read no faster than it is. */
const WEIGHTS = Float32Array.from({ length: HALF * PHASES + 2 }, (_, i) => {
  const d = i / PHASES, x = Math.PI * d, w = Math.min(1, d / HALF);
  return (x ? Math.sin(x) / x : 1) * (0.42 + 0.5 * Math.cos(Math.PI * w) + 0.08 * Math.cos(2 * Math.PI * w));
});

/** What a sound is at a place between its samples. ratio: how fast it is read there; the faster, the wider the weights reach, which leaves out what would be too high. */
function between(x: Float32Array, at: number, ratio: number): number {
  const cut = ratio > ROOM ? Math.min(1, ROOM / ratio) : 1, reach = HALF / cut, scale = cut * PHASES;
  const from = Math.max(0, Math.ceil(at - reach)), to = Math.min(x.length - 1, Math.floor(at + reach));
  let sum = 0;
  for (let i = from; i <= to; i++) sum += x[i] * WEIGHTS[Math.round(Math.abs(i - at) * scale)];
  return sum * cut;
}

/** The sound asked for: a channel for each there was. */
export function makeTake({ channels, rate, map, secs, semis = 0, back, bends }: TakeJob): Float32Array[] {
  const turned = back ? channels.map(c => c.slice().reverse()) : channels, length = Math.max(0, Math.round(secs * rate));
  if (bends?.some(b => b[1])) {
    const path = new PitchPath(map, secs, semis, bends);
    return stretch(turned, rate, path.stretchMap(), path.length).map(c => Float32Array.from({ length }, (_, o) => between(c, path.readAt(o / rate) * rate, path.speedAt(o / rate))));
  }
  if (!semis) return stretch(turned, rate, map, secs);
  const ratio = ratioOf(semis);
  return stretch(turned, rate, map.map(([from, to]) => [from, to * ratio] as const), secs * ratio).map(c => Float32Array.from({ length }, (_, o) => between(c, o * ratio, ratio)));
}
