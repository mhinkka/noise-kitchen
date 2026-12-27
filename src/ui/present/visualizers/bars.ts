// How loud each pitch is now, as pillars of light from the lowest in the middle to the highest at both sides, with marks that fall slowly from their tops.
import { BANDS, type Frame, type Visualizer } from './visualizer';

/** How fast the marks fall, in heights of the whole a second. */
const FALL = 0.35;

/** The visualizer. */
export class Bars implements Visualizer {
  private readonly tops = new Float32Array(BANDS);

  draw({ g, w, h, dt, bands, tints }: Frame) {
    const wide = w / 2 / BANDS, fill = g.createLinearGradient(0, h, 0, h * 0.35);
    // From the first colour at the ground to others higher up
    tints.slice(0, 4).forEach((c, i, all) => fill.addColorStop(all.length > 1 ? i / (all.length - 1) : 0, c));
    g.fillStyle = fill;
    bands.forEach((loud, i) => {
      this.tops[i] = Math.max(loud, this.tops[i] - FALL * dt);
      const tall = Math.max(2, loud * h * 0.6), top = this.tops[i] * h * 0.6;
      for (const x of [w / 2 + i * wide, w / 2 - (i + 1) * wide]) {
        g.globalAlpha = 0.75;
        g.fillRect(x + wide * 0.14, h - tall, wide * 0.72, tall);
        g.globalAlpha = 0.95;
        g.fillRect(x + wide * 0.14, h - top - h * 0.012, wide * 0.72, h * 0.004 + 1);
      }
    });
  }
}
