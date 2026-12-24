// The room reverb's signal processing: the first echoes of a box-shaped room, worked out from where its walls are, and after them a tail
// from eight delay lines that feed each other. This class must stay self-contained (no imports, no outside names): its source text is also
// loaded on its own into an AudioWorklet. See decision 108.

/** Settings of the reverb, in the units of the ROOM module's knobs. */
export interface RoomSettings {
  /** The longest side of the room, metres. */ size: number;
  /** How long the tail takes to fall by 60 dB, seconds. */ decay: number;
  /** How far away the sound is, 0–1. */ dist: number;
  /** How much the walls swallow of the highs, 0–1. */ damp: number;
  /** Seconds before the first echo, added to those the room has. */ predelay: number;
  /** Low cut before the room, Hz. */ lowcut: number;
}

/** An echo: from which input channel, into which output, how many samples late, and how loud. */
interface Echo { from: number; to: number; at: number; gain: number }

/** Stereo room reverb. process() takes left and right (±5 V) and a control voltage for Decay, and writes the echoes and the tail only. */
export class RoomDsp {
  /** Longer than any of its delays, so a silent output means an empty room. */
  readonly ringsOut = 1;
  /** Current settings; assign fields to change them. */
  p: RoomSettings = { size: 9, decay: 0.9, dist: 0.4, damp: 0.45, predelay: 0, lowcut: 80 };
  private readonly sr: number;
  /** The last sound of each input channel, and the place written next. */
  private readonly past: Float32Array[];
  private w = 0;
  /** The echoes that play, those that take over from them, and how far they have. */
  private echoes: Echo[] = [];
  private coming: Echo[] | null = null;
  private fade = 0;
  private made = '';
  /** Allpass filters that smear what goes into the tail, three for each side. */
  private readonly smear: { b: Float32Array; w: number }[];
  /** The lines of the tail, their lengths now, and the damping of each. */
  private readonly lines: Float32Array[];
  private lw = 0;
  private readonly len: Float64Array;
  private readonly lp: Float64Array;
  private readonly inLp = [0, 0];
  private readonly inHp = [0, 0];
  private phase = 0;

  /** Makes room for the largest Size and Pre-delay at sample rate sr. */
  constructor(sr: number) {
    this.sr = sr;
    this.past = [0, 1].map(() => new Float32Array(Math.ceil(sr * 0.65)));
    this.smear = [4.1, 6.7, 9.3, 4.7, 6.1, 10.1].map(ms => ({ b: new Float32Array(Math.round(ms * sr / 1000)), w: 0 }));
    this.lines = Array.from({ length: 8 }, () => new Float32Array(Math.ceil(sr * 0.2)));
    this.len = new Float64Array(8);
    this.lp = new Float64Array(8);
  }

  /** Empties the room at once. */
  clear() {
    for (const b of [...this.past, ...this.smear.map(s => s.b), ...this.lines]) b.fill(0);
    this.lp.fill(0); this.inLp.fill(0); this.inHp.fill(0);
  }

  /** Width and height of a room by its length: the proportions of a good listening room, and no hall higher than 12 m. */
  private sides(): [number, number, number] { const { size } = this.p; return [size, size * 0.77, Math.min(12, size * 0.45)]; }

  /** The loudest echoes, by mirroring the two sound sources in the walls, floor and ceiling up to three times. */
  private echoesNow(): Echo[] {
    const { dist, damp, predelay } = this.p, side = this.sides(), [L, W, H] = side, out: Echo[] = [];
    const far = (0.08 + 0.5 * dist) * L, ear = [0.7 * L, 0.51 * W, 0.42 * H], bounce = 0.88 - 0.25 * damp;
    for (let from = 0; from < 2; from++) {
      const src = [ear[0] - far, ear[1] + (from ? 0.35 : -0.35) * far, 0.47 * H];
      for (let to = 0; to < 2; to++) {
        const y0 = ear[1] + (to ? 0.09 : -0.09), direct = Math.hypot(src[0] - ear[0], src[1] - y0, src[2] - ear[2]), all: Echo[] = [];
        for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) for (let c = -3; c <= 3; c++) {
          const n = Math.abs(a) + Math.abs(b) + Math.abs(c);
          if (!n || n > 3) continue;
          const [x, y, z] = [a, b, c].map((m, i) => m * side[i] + (m % 2 ? side[i] - src[i] : src[i]));
          const d = Math.hypot(x - ear[0], y - y0, z - ear[2]), towards = (y - y0) / d * (to ? 1 : -1); // the head is in the way of the far ear
          all.push({ from, to, at: Math.round(((d - direct) / 343 + predelay) * this.sr), gain: direct / d * bounce ** n * (0.7 + 0.3 * towards) });
        }
        out.push(...all.sort((p, q) => q.gain - p.gain).slice(0, 12));
      }
    }
    return out;
  }

  /** Processes one block: ins holds up to three channels (missing ones read as silence). */
  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array) {
    const n = outL.length, { p, sr, past, lines, len, lp } = this, size = past[0].length, room = lines[0].length;
    const ch = (i: number) => (ins.length > i && ins[i].length ? ins[i] : null);
    const input = [ch(0), ch(1)], cv = ch(2);
    // Control voltage: each 2 V double the time
    const decay = Math.min(20, Math.max(0.05, p.decay * 2 ** ((cv ? cv[cv.length - 1] : 0) / 2)));

    const key = [p.size, p.dist, p.damp, p.predelay].join();
    if (key !== this.made && !this.coming) {
      this.made = key;
      if (this.echoes.length) { this.coming = this.echoesNow(); this.fade = 0; } else this.echoes = this.echoesNow();
    }

    // The tail: how far sound goes between two walls, on average, says how long its lines are
    const [L, W, H] = this.sides(), way = 4 * L * W * H / (2 * (L * W + W * H + L * H)) / 343;
    const mean = Math.min(0.085, Math.max(0.018, 2 * way)) * sr, high = decay * (1 - 0.88 * p.damp);
    const ratio = [0.61, 0.727, 0.823, 0.941, 1.069, 1.187, 1.327, 1.487], step = new Float64Array(8), gain = new Float64Array(8), pole = new Float64Array(8);
    this.phase = (this.phase + n / sr * 0.37) % 1;
    let left = 0;
    for (let i = 0; i < 8; i++) {
      // Lengths glide to where they should be, and wander a little, so that no tone of a line stands out
      const want = ratio[i] * mean + 0.00022 * sr * (1 + Math.sin(2 * Math.PI * (this.phase + i / 8)));
      if (!len[i]) len[i] = want;
      step[i] = (want - len[i]) * Math.min(1, 12 * n / sr) / n;
      const secs = ratio[i] * mean / sr, g = 10 ** (-3 * secs / decay), h = 10 ** (-3 * secs * (1 / high - 1 / decay));
      pole[i] = (1 - h) / (1 + h);
      gain[i] = g * (1 - pole[i]);
      left += g * g / 8;
    }
    // As loud whatever the time: only its length changes. From afar more of what is heard is the tail
    const tail = 2.2 * Math.sqrt(1 - left) * (0.25 + 0.75 * p.dist), late = Math.round((p.predelay + way * 0.7) * sr);
    const cut = 1 - Math.exp(-2 * Math.PI * p.lowcut / sr), soft = 1 - Math.exp(-2 * Math.PI * Math.min(sr * 0.45, 18000 * (1 - 0.8 * p.damp)) / sr);
    const v = new Float64Array(8), fadeStep = 1 / (0.04 * sr);

    for (let s = 0; s < n; s++) {
      for (let c = 0; c < 2; c++) {
        const x = (input[c] ? input[c]![s] : 0) + 1e-18;
        this.inLp[c] += soft * (x - this.inLp[c]);
        this.inHp[c] += cut * (this.inLp[c] - this.inHp[c]);
        past[c][this.w] = this.inLp[c] - this.inHp[c];
      }
      const o = [0, 0];
      const { echoes, coming } = this, a = coming ? 1 - this.fade : 1;
      for (let i = 0; i < echoes.length; i++) { const e = echoes[i]; let k = this.w - e.at; if (k < 0) k += size; o[e.to] += past[e.from][k] * e.gain * a; }
      if (coming) {
        for (let i = 0; i < coming.length; i++) { const e = coming[i]; let k = this.w - e.at; if (k < 0) k += size; o[e.to] += past[e.from][k] * e.gain * this.fade; }
        if ((this.fade += fadeStep) >= 1) { this.echoes = coming; this.coming = null; }
      }
      // Into the tail, smeared
      let k = this.w - late; if (k < 0) k += size;
      const into = [past[0][k], past[1][k]];
      for (let i = 0; i < 6; i++) {
        const l = this.smear[i], c = i < 3 ? 0 : 1, z = l.b[l.w], y = into[c] + 0.62 * z;
        l.b[l.w] = y; l.w = (l.w + 1) % l.b.length;
        into[c] = z - 0.62 * y;
      }
      for (let i = 0; i < 8; i++) {
        len[i] += step[i];
        let pos = this.lw - len[i]; if (pos < 0) pos += room;
        const j = Math.floor(pos), f = pos - j, b = lines[i], x = b[j % room] * (1 - f) + b[(j + 1) % room] * f;
        lp[i] = x * gain[i] + lp[i] * pole[i];
        v[i] = lp[i];
      }
      o[0] += tail * (v[0] - v[2] + v[4] - v[6]);
      o[1] += tail * (v[1] - v[3] + v[5] - v[7]);
      // Every line feeds every other one, none louder than what came in (a Hadamard matrix)
      for (let h = 1; h < 8; h *= 2) for (let i = 0; i < 8; i += 2 * h) for (let j = i; j < i + h; j++) { const x = v[j], y = v[j + h]; v[j] = x + y; v[j + h] = x - y; }
      for (let i = 0; i < 8; i++) lines[i][this.lw] = v[i] * 0.35355339059327373 + into[i % 2] * (i < 4 ? 0.5 : -0.5);
      this.w = (this.w + 1) % size;
      this.lw = (this.lw + 1) % room;
      outL[s] = o[0]; outR[s] = o[1];
    }
  }
}
