// How loud a sound is in a few bands of pitch, each as wide to the ear as the next: a rough look at it, for pictures that move with the music.

/** The lowest and highest pitch that count, in Hz: below and above there is little to see in music. */
const LOWEST = 40, HIGHEST = 14000;
/** How much the highest band is raised, as high tones are weaker in all music. */
const TILT = 0.6;

/** The loudest reading in each band, 0–1. bins: as an AnalyserNode gives them, 0–255 from 0 Hz to half the rate; out: where the bands go, as many as it holds. */
export function soundBands(bins: Uint8Array, rate: number, out: Float32Array): Float32Array {
  const width = rate / 2 / bins.length, edge = (i: number) => (LOWEST * (HIGHEST / LOWEST) ** (i / out.length)) / width;
  for (let i = 0; i < out.length; i++) {
    const from = Math.min(bins.length - 1, Math.floor(edge(i))), to = Math.min(bins.length, Math.max(from + 1, Math.floor(edge(i + 1))));
    let most = 0;
    for (let k = from; k < to; k++) most = Math.max(most, bins[k]);
    out[i] = Math.min(1, (most / 255) * (1 + (TILT * i) / out.length));
  }
  return out;
}
