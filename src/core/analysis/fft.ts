// The fast Fourier transform: which frequencies are in a stretch of sound, and how strong each is. Everything in core/analysis/ that speaks of
// frequencies is worked out with it.

/** The transform itself, for complex numbers and one size, a power of two. It works in place. */
export class Fft {
  /** Where the number at each place must be put before `run`, which leaves them in order. */
  readonly swap: Uint32Array;
  private readonly cos: Float64Array;
  private readonly sin: Float64Array;

  constructor(readonly size: number) {
    const bits = Math.round(Math.log2(size));
    if (2 ** bits !== size || size < 4) throw new Error('The size of a spectrum must be a power of two.');
    this.swap = new Uint32Array(size);
    for (let i = 1; i < size; i++) this.swap[i] = (this.swap[i >> 1] >> 1) | ((i & 1) << (bits - 1));
    this.cos = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / size));
    this.sin = Float64Array.from({ length: size / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / size));
  }

  /** Transforms the real and imaginary parts, given in the places that `swap` tells. */
  run(re: Float64Array, im: Float64Array) {
    const { size, cos, sin } = this;
    for (let half = 1; half < size; half *= 2) {
      const step = size / (2 * half);
      for (let i = 0; i < size; i += 2 * half) {
        for (let k = 0, w = 0; k < half; k++, w += step) {
          const a = i + k, b = a + half, r = re[b] * cos[w] - im[b] * sin[w], j = re[b] * sin[w] + im[b] * cos[w];
          re[b] = re[a] - r; im[b] = im[a] - j;
          re[a] += r; im[a] += j;
        }
      }
    }
  }
}

/** Works out the spectrum of stretches of one size, a power of two, seen through a Hann window so that a tone does not smear over all of it. */
export class Spectrum {
  /** How many frequencies there are, from 0 up to half the sample rate. */
  readonly bins: number;
  private readonly window: Float64Array;
  private readonly fft: Fft;
  private readonly re: Float64Array;
  private readonly im: Float64Array;
  /** The sum of the window, and of its squares: what a tone and a noise are divided by. */
  private readonly sum: number;
  private readonly squares: number;

  constructor(readonly size: number) {
    this.fft = new Fft(size);
    this.bins = size / 2 + 1;
    this.window = Float64Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    this.sum = this.window.reduce((a, b) => a + b, 0);
    this.squares = this.window.reduce((a, b) => a + b * b, 0);
    this.re = new Float64Array(size);
    this.im = new Float64Array(size);
  }

  /** The amplitude at each frequency of the stretch that starts at `from`, into out: a sine of amplitude 1 gives 1. What lies outside the sound counts as silence. */
  amplitudes(x: Float32Array, from: number, out: Float32Array): Float32Array {
    this.run(x, from);
    const by = 2 / this.sum;
    for (let k = 0; k < this.bins; k++) out[k] = Math.hypot(this.re[k], this.im[k]) * by;
    return out;
  }

  /** The energy at each frequency, into out: together they are the mean square of the stretch. */
  energies(x: Float32Array, from: number, out: Float32Array): Float32Array {
    this.run(x, from);
    const by = 2 / (this.squares * this.size);
    for (let k = 0; k < this.bins; k++) out[k] = (this.re[k] ** 2 + this.im[k] ** 2) * by;
    return out;
  }

  private run(x: Float32Array, from: number) {
    const { size, re, im, window, fft: { swap } } = this;
    for (let i = 0; i < size; i++) { const at = from + i; re[swap[i]] = at >= 0 && at < x.length ? x[at] * window[i] : 0; }
    im.fill(0);
    this.fft.run(re, im);
  }
}

/** The power of two nearest to a number of samples. */
export const nearestSize = (samples: number) => 2 ** Math.max(2, Math.round(Math.log2(samples)));
