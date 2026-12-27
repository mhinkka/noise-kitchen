// Curtains of northern lights, in the colours of the tracks: each hangs over a part of the pitches, and its rays reach higher as those get louder.
import { BANDS, RAY, type Frame, type Visualizer } from './visualizer';

/** How many curtains there are, and of how many rays each is made. */
const CURTAINS = 4, RAYS = 160;

/** How loud it is at a place among the bands, gliding from the middle of one to that of the next. */
function loudAt(bands: Float32Array, place: number): number {
  const at = Math.min(BANDS - 1, Math.max(0, place - 0.5)), i = Math.floor(at), part = at - i;
  return bands[i] + (bands[Math.min(BANDS - 1, i + 1)] - bands[i]) * part * part * (3 - 2 * part);
}

/** The visualizer. */
export class Aurora implements Visualizer {
  draw({ g, w, h, t, bands, level, tints }: Frame) {
    // On whole pixels, as rays that overlap or lie apart by a part of one show as stripes
    const edge = (i: number) => Math.round((i * w) / RAYS);
    for (let c = 0; c < CURTAINS; c++) {
      const ray = RAY.of(tints[c % tints.length]), foot = h * (0.45 + 0.15 * c), way = c % 2 ? 1 : -1;
      for (let i = 0; i < RAYS; i++) {
        const x = i / RAYS, loud = loudAt(bands, ((c + x) * BANDS) / CURTAINS);
        const wave = Math.sin(x * 5 + t * 0.21 * way + c * 2) * 0.09 + Math.sin(x * 11 - t * 0.33 + c) * 0.035;
        // Folds of the curtain, which wander along it
        const fold = 0.6 + 0.4 * Math.sin(x * 26 + t * 0.7 * way + 4 * Math.sin(x * 4 + t * 0.17 + c));
        const tall = h * (0.22 + 0.45 * loud);
        g.globalAlpha = Math.min(1, (0.14 + 0.25 * level + 0.6 * loud) * fold);
        g.drawImage(ray, edge(i), foot + wave * h - tall, edge(i + 1) - edge(i), tall);
      }
    }
  }
}
