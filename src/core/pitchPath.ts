// How a recording is read whose pitch changes along the way: how fast at each moment, and how far that has come. The sound is first stretched
// along a map bent by as much the other way (stretchMap), so that reading it at the changing speed brings everything back to its place: what is
// higher lasts no shorter. Pure rules for core/madeTake.ts. See docs/clip-envelopes-plan.md, decision 4.
import { along, type TimeMap } from './stretch';
import { lineValue, type TakeLine } from './takeLines';

/** How many times as fast a sound goes that is so many semitones higher. */
export const ratioOf = (semis: number) => 2 ** (semis / 12);

/** The speed is worked out this often, and goes evenly in between; and the map has a point this often where the pitch changes, in seconds. */
const STEP = 0.001, MAP_STEP = 0.01;

/** The way through a sound. */
export class PitchPath {
  /** The speed at each step of the time that is heard, and how many seconds of the stretched sound were read before it. */
  private readonly speeds: Float64Array;
  private readonly read: Float64Array;

  /** map: from seconds of the recording to those heard, `secs` in all; semis: how much higher all of it is; bends: how much more along the way, in semitones by seconds of the recording. */
  constructor(private readonly map: TimeMap, private readonly secs: number, semis: number, private readonly bends: TakeLine) {
    const n = Math.ceil(secs / STEP) + 2;
    this.speeds = Float64Array.from({ length: n }, (_, i) => ratioOf(semis + lineValue(bends, along(map, i * STEP, 1))));
    this.read = new Float64Array(n);
    for (let i = 1; i < n; i++) this.read[i] = this.read[i - 1] + ((this.speeds[i - 1] + this.speeds[i]) / 2) * STEP;
  }

  /** How many seconds of the stretched sound are read up to a moment. */
  readAt(secs: number): number {
    const i = Math.min(this.read.length - 2, Math.max(0, Math.floor(secs / STEP))), x = secs - i * STEP, a = this.speeds[i];
    return this.read[i] + a * x + ((this.speeds[i + 1] - a) * x * x) / (2 * STEP);
  }

  /** How fast it is read at a moment. */
  speedAt(secs: number): number {
    const x = secs / STEP, i = Math.min(this.speeds.length - 2, Math.max(0, Math.floor(x)));
    return this.speeds[i] + (this.speeds[i + 1] - this.speeds[i]) * (x - i);
  }

  /** How long the stretched sound is. */
  get length(): number { return this.readAt(this.secs); }

  /** The map to stretch the recording along before it is read. */
  stretchMap(): TimeMap {
    const { map, bends, secs } = this, times = [...map.map(p => p[1])];
    bends.forEach(([at, semis], i) => {
      const from = along(map, at, 0), next = bends[i + 1];
      times.push(from);
      if (!next || next[1] === semis) return;
      for (let t = from + MAP_STEP, to = along(map, next[0], 0); t < to; t += MAP_STEP) times.push(t);
    });
    const sorted = times.filter(t => t >= 0 && t <= secs).sort((a, b) => a - b);
    return sorted.filter((t, i) => !i || t - sorted[i - 1] > 1e-6).map(t => [along(map, t, 1), this.readAt(t)] as const);
  }
}
