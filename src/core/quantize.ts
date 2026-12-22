// Rounding pitches to some notes of the octave, as a curve that a WaveShaper can follow. The rules behind QUANT.

/**
 * How far above halfway between two notes a pitch still goes to the lower one, in semitones. A pitch exactly halfway, such as B flat
 * between A flat and C, is common in a tune. With the step of the curve right there, the shaper would draw a line from one side to the
 * other and give a pitch between the two, out of tune. So the step is moved out of the way, further than any voltage in tune strays.
 */
const LEAN = 0.05;

/** The pitch in semitones, among notes (0 for C to 11) of any octave, that one goes to: the nearest, or the lower of two as near. */
export function nearestOf(notes: readonly number[], semis: number): number {
  const from = semis - LEAN, octave = Math.floor(from / 12);
  let best = semis, dist = Infinity;
  for (let o = octave - 1; o <= octave + 1; o++) {
    for (const n of notes) {
      const s = o * 12 + n, d = Math.abs(s - from);
      if (d < dist) { dist = d; best = s; }
    }
  }
  return best;
}

/** The curve that takes every voltage from −range to range (1 V to the octave) to the nearest of some notes; without any it changes nothing. */
export function quantizeCurve(notes: readonly number[], range: number, size: number): Float32Array {
  return Float32Array.from({ length: size }, (_, i) => nearestOf(notes, ((i / (size - 1)) * 2 - 1) * range * 12) / 12 / range);
}
