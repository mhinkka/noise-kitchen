// How much an equalizer raises or lowers each frequency. The bands are the browser's own filters, worked out here by the
// same formulas, so that EQ can draw its curve before any sound is played.

/** The kinds of filter an equalizer is made of, by the names the browser gives them. */
export type EqKind = 'highpass' | 'lowshelf' | 'peaking' | 'highshelf';

/** One band. gain: in dB, not used by a highpass; q: how narrow it is, not used by a shelf. */
export interface EqBand { kind: EqKind; freq: number; gain: number; q: number }

/** The Low cut knob at its lowest does nothing, so that no bass is lost unasked. */
export const CUT_OFF = 10;
/** Whether a Low cut frequency takes anything away. */
export const cuts = (freq: number) => freq > CUT_OFF * 1.02;

/** The bands that EQ's knobs set, in the order the sound passes them. Without a low cut, its band is a peak of no height. */
export const eqBands = (p: Readonly<Record<string, number>>): EqBand[] => [
  { kind: cuts(p.cut) ? 'highpass' : 'peaking', freq: p.cut, gain: 0, q: Math.SQRT1_2 },
  { kind: 'lowshelf', freq: p.lf, gain: p.lg, q: 1 },
  { kind: 'peaking', freq: p.f1, gain: p.g1, q: p.q1 },
  { kind: 'peaking', freq: p.f2, gain: p.g2, q: p.q2 },
  { kind: 'highshelf', freq: p.hf, gain: p.hg, q: 1 },
];

type Three = [now: number, before: number, twoBefore: number];

/** The numbers of a band's filter: what it makes of the input (b) and of its own output (a), now and one and two samples ago. */
function coefficients({ kind, freq, gain, q }: EqBand, rate: number): { b: Three; a: Three } {
  const w = 2 * Math.PI * Math.min(freq / rate, 0.4999), cos = Math.cos(w), sin = Math.sin(w), A = 10 ** (gain / 40), al = sin / (2 * q);
  if (kind === 'highpass') return { b: [(1 + cos) / 2, -1 - cos, (1 + cos) / 2], a: [1 + al, -2 * cos, 1 - al] };
  if (kind === 'peaking') return { b: [1 + al * A, -2 * cos, 1 - al * A], a: [1 + al / A, -2 * cos, 1 - al / A] };
  // A high shelf is a low one with the frequencies turned around
  const side = kind === 'lowshelf' ? 1 : -1, c = cos * side, k = 2 * Math.sqrt(A) * sin * Math.SQRT1_2;
  return {
    b: [A * (A + 1 - (A - 1) * c + k), side * 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - k)],
    a: [A + 1 + (A - 1) * c + k, side * -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - k],
  };
}

/** How much bands together raise a frequency, in dB, at a sample rate. */
export function eqGain(bands: readonly EqBand[], freq: number, rate = 48000): number {
  const w = 2 * Math.PI * freq / rate;
  const size = ([x, y, z]: Three) => Math.hypot(x + y * Math.cos(w) + z * Math.cos(2 * w), y * Math.sin(w) + z * Math.sin(2 * w));
  return bands.reduce((sum, band) => {
    const { a, b } = coefficients(band, rate);
    return sum + 20 * Math.log10(Math.max(1e-6, size(b) / size(a)));
  }, 0);
}
