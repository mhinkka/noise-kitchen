// The warps of WAVE: ways of bending the round of a wave as it is read, by an amount from 0, which leaves it as it is, to 1. Here for the picture and
// for the words; the processor (audio/waveDsp.ts) has the same sums, as it must hold all it needs. A test compares them. See decision 145.

/** Their names, by number, and what each does. */
export const WARPS = ['Off', 'Bend', 'Squeeze', 'Mirror', 'Sync', 'Steps'] as const;
export const WARP_DOCS: readonly string[] = [
  'Plays the waves as they are.',
  'Pushes the wave to one side: a gentle way to more overtones, from any wave.',
  'Squeezes the wave into a part of its round, with a rest after it. It gets thin and nasal, as a pulse does with its width.',
  'Plays each wave there and back. It loses its edge, and the overtones an octave up come forward.',
  'Starts the wave again several times in a round: the tearing sound of one oscillator that restarts another. Move Warp while a note sounds.',
  'Looks at the wave only so many times in a round: coarse and digital, down to two steps.',
];

/** The most times faster than its round a wave is squeezed, as a share taken from the round, and how many more rounds Sync fits in. */
const TIGHTEST = 0.875, MORE = 7;

/** A wave with a warp on it, with as many numbers as it has. */
export function warpedWave(wave: Float32Array, kind: number, amount: number): Float32Array {
  const n = wave.length, at = (x: number) => { const i = (x - Math.floor(x)) * n, j = Math.floor(i), f = i - j; return wave[j % n] * (1 - f) + wave[(j + 1) % n] * f; };
  if (!amount || !kind) return wave;
  const b = 0.5 * (1 - TIGHTEST * amount), wide = 1 - TIGHTEST * amount, rounds = 1 + MORE * amount, steps = 2 ** (6.5 - 5.5 * amount), share = Math.min(1, amount * 20);
  const of = (p: number): number => {
    switch (kind) {
      case 1: return at(p < b ? (0.5 * p) / b : 0.5 + (0.5 * (p - b)) / (1 - b));
      case 2: return at(p < wide ? p / wide : 0);
      case 3: return at(p) + amount * (at(p < 0.5 ? 2 * p : 2 - 2 * p) - at(p));
      case 4: return at(p * rounds);
      default: return at(p) + share * (at((Math.floor(p * steps) + 0.5) / steps) - at(p));
    }
  };
  return Float32Array.from({ length: n }, (_, i) => of(i / n));
}
