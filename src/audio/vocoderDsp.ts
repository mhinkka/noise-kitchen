// Processor of VOCODER: gives one sound the changing tone of another. Self-contained: its source is also loaded alone into an AudioWorklet.

/**
 * Splits the voice and the carrier into the same row of bands, from low to high, and plays each band of the carrier as loud as that
 * band of the voice is now. Each band is three band-pass filters in a row, about as wide as the step to the next. Shift moves the
 * carrier's bands but not the voice's, which makes the mouth sound smaller or larger. The highest part of the voice, its s and t, goes
 * straight through as Consonants, as few carriers have anything up there. Without a carrier, noise takes its place: a whisper.
 * Input channels: 0 voice, 1 carrier. Output channels: left and right, the same.
 */
export class VocoderDsp {
  /** Settings: the knobs, then whether a carrier is patched. */
  p = { bands: 16, shift: 0, att: 0.004, rel: 0.05, hiss: 0.3, mix: 1, level: 1, hold: 0, carOn: 0 };
  /** Once the voice and the carrier stop, nothing more comes out after this. */
  readonly ringsOut = 1;
  post?: (msg: object) => void;

  private readonly sr: number;
  /** How many filters in a row each band has: more tell the bands apart better, which makes words clearer. */
  private readonly stages = 3;
  /** What the filters were last made for. */
  private made = '';
  private n = 0;
  /** For each band: b0, a1 and a2 of its filter for the voice, and the same for the carrier, and how much it is raised. */
  private coef = new Float64Array(0);
  /** For each band, the two past values of each of its filters: those of the voice, then those of the carrier. */
  private state = new Float64Array(0);
  private env = new Float64Array(0);
  private seed = 1;
  private hp = 0;
  private hp2 = 0;
  private untilPost = 0;
  private told = true;

  constructor(sampleRate: number) { this.sr = sampleRate; }

  clear() { this.state.fill(0); this.env.fill(0); this.hp = this.hp2 = 0; }

  /** Works out the filters again if Bands or Shift was turned. */
  private prepare() {
    const { bands, shift } = this.p, key = bands + ' ' + shift;
    if (key === this.made) return;
    this.made = key;
    const n = Math.max(4, Math.round(bands)), LOW = 110, HIGH = 7600, step = Math.log2(HIGH / LOW) / (n - 1);
    if (n !== this.n) {
      this.n = n;
      this.state = new Float64Array(n * 4 * this.stages);
      this.env = new Float64Array(n);
      this.coef = new Float64Array(n * 7);
    }
    const put = (at: number, hz: number) => {
      const w = 2 * Math.PI * Math.min(hz, this.sr * 0.45) / this.sr, sin = Math.sin(w);
      // Wider than the step, as several filters in a row are narrower than one
      const alpha = sin * Math.sinh(Math.LN2 / 2 * step * 1.6 * w / sin), a0 = 1 + alpha;
      this.coef[at] = alpha / a0;
      this.coef[at + 1] = -2 * Math.cos(w) / a0;
      this.coef[at + 2] = (1 - alpha) / a0;
    };
    for (let i = 0; i < n; i++) {
      const hz = LOW * 2 ** (i * step);
      put(i * 7, hz);
      put(i * 7 + 3, hz * 2 ** (shift / 12));
      // Voices and synths are both weaker up high, and multiplied they would be far too dull. Wide bands hold more of both
      this.coef[i * 7 + 6] = 1.5 * Math.sqrt(hz / 500 * 0.4 / step);
    }
  }

  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array) {
    this.prepare();
    const STAGES = this.stages;
    const P = this.p, voice = ins[0], carrier = P.carOn >= 0.5 ? ins[1] : null, { n, coef, state, env } = this;
    const up = 1 - Math.exp(-1 / Math.max(1, P.att * this.sr)), down = 1 - Math.exp(-1 / Math.max(1, P.rel * this.sr));
    const hold = P.hold >= 0.5, wet = P.mix * P.level, dry = (1 - P.mix) * P.level, hiss = P.hiss * wet, edge = 1 - Math.exp(-2 * Math.PI * 5000 / this.sr);
    for (let s = 0; s < outL.length; s++) {
      const v = voice ? voice[s] : 0;
      let c: number;
      if (P.carOn >= 0.5) c = carrier ? carrier[s] : 0;
      else {
        this.seed = (this.seed * 16807) % 2147483647;
        c = this.seed / 1073741823.5 * 4 - 4;
      }
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const k = i * 7, z = i * 4 * STAGES;
        if (!hold) {
          const b = coef[k], a1 = coef[k + 1], a2 = coef[k + 2];
          let x = v;
          for (let q = z; q < z + 2 * STAGES; q += 2) {
            const y = b * x + state[q];
            state[q] = state[q + 1] - a1 * y;
            state[q + 1] = -b * x - a2 * y;
            x = y;
          }
          const loud = x < 0 ? -x : x;
          env[i] += (loud - env[i]) * (loud > env[i] ? up : down);
        }
        const b = coef[k + 3], a1 = coef[k + 4], a2 = coef[k + 5];
        let x = c;
        for (let q = z + 2 * STAGES; q < z + 4 * STAGES; q += 2) {
          const y = b * x + state[q];
          state[q] = state[q + 1] - a1 * y;
          state[q + 1] = -b * x - a2 * y;
          x = y;
        }
        sum += x * env[i] * coef[k + 6];
      }
      // The highest part of the voice: what two gentle low-pass filters take away
      this.hp += (v - this.hp) * edge;
      const high = v - this.hp;
      this.hp2 += (high - this.hp2) * edge;
      outL[s] = outR[s] = sum * wet + (high - this.hp2) * hiss * (hold ? 0 : 1) + v * dry;
    }
    // Crumbs too small to hear are slow to compute with
    for (let i = 0; i < state.length; i++) if (state[i] < 1e-15 && state[i] > -1e-15) state[i] = 0;
    for (let i = 0; i < n; i++) if (env[i] < 1e-9) env[i] = 0;
    this.tell(outL.length);
  }

  /** Sends how loud each band is, for the panel, some thirty times a second, until all are silent. */
  private tell(samples: number) {
    if ((this.untilPost -= samples) > 0) return;
    this.untilPost = this.sr / 30;
    const loud = this.env.some(e => e > 1e-3);
    if (loud || this.told) this.post?.({ bands: Array.from(this.env) });
    this.told = loud;
  }
}
