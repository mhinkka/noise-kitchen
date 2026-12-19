// Changes the sample rate of a stream of audio blocks, for files in formats that only take some rates
// (MP3 cannot store the in-between rates the app may run at, see rateRotation.ts). A windowed-sinc
// filter: each output sample is a weighted sum of the input samples around its position, the weights
// read from a table worked out once. Going down in rate, the filter also removes what the lower rate
// cannot hold.

/** Input samples weighed on each side of an output sample. */
const HALF = 16;
/** Positions between two input samples the weights are worked out for. */
const PHASES = 512;

/** The window that tapers the weights to 0 at HALF samples away (Blackman). */
const blackman = (x: number) => 0.42 + 0.5 * Math.cos(Math.PI * x) + 0.08 * Math.cos(2 * Math.PI * x);

/** Turns blocks at one sample rate into blocks at another, keeping what it needs between blocks. */
export class Resampler {
  /** Input samples per output sample. */
  private readonly step: number;
  /** Weights: for each phase, 2·HALF taps, for input samples −HALF+1 … HALF around the output's position. */
  private readonly table: Float32Array;
  /** The last 2·HALF input samples of each channel, ahead of the next block. */
  private readonly hist: Float32Array[];
  /** Where the next output sample falls, in input samples from the start of hist. */
  private pos = 2 * HALF;

  /** Converts channels channels of audio from rate from to rate to (Hz). */
  constructor(from: number, to: number, channels: number) {
    this.step = from / to;
    // Going down, the filter cuts a little below the most the lower rate can hold, to leave it room to roll off
    const cut = to >= from ? 1 : 0.92 * to / from;
    this.table = new Float32Array((PHASES + 1) * 2 * HALF);
    for (let p = 0; p <= PHASES; p++) {
      for (let k = 0; k < 2 * HALF; k++) {
        const d = k - HALF + 1 - p / PHASES; // distance from the output's position to this input sample
        const x = Math.PI * cut * d;
        const sinc = d === 0 ? 1 : Math.sin(x) / x;
        this.table[p * 2 * HALF + k] = Math.abs(d) < HALF ? cut * sinc * blackman(d / HALF) : 0;
      }
    }
    this.hist = Array.from({ length: channels }, () => new Float32Array(2 * HALF));
  }

  /** Converts the next block (one array per channel, all the same length); returns what is ready. */
  process(ch: Float32Array[]): Float32Array[] {
    const n = ch[0].length, len = 2 * HALF + n;
    const bufs = this.hist.map((h, c) => { const b = new Float32Array(len); b.set(h); b.set(ch[c], 2 * HALF); return b; });
    // Output samples whose every input sample is here: positions up to len − HALF − 1
    const count = Math.max(0, Math.floor((len - HALF - 1 - this.pos) / this.step) + 1);
    const outs = bufs.map(() => new Float32Array(count));
    let pos = this.pos;
    for (let o = 0; o < count; o++, pos += this.step) {
      const i = Math.floor(pos), t = Math.round((pos - i) * PHASES) * 2 * HALF, first = i - HALF + 1;
      for (let c = 0; c < bufs.length; c++) {
        const b = bufs[c];
        let sum = 0;
        for (let k = 0; k < 2 * HALF; k++) sum += b[first + k] * this.table[t + k];
        outs[c][o] = sum;
      }
    }
    bufs.forEach((b, c) => this.hist[c].set(b.subarray(len - 2 * HALF)));
    this.pos = pos - n;
    return outs;
  }

  /** The output still held back at the end of the stream. */
  flush(): Float32Array[] {
    return this.process(this.hist.map(() => new Float32Array(HALF + 1)));
  }
}
