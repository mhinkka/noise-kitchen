/// <reference lib="es2021.weakref" />
// WAVE processor: plays a wavetable prepared by core/wavetableBands.ts, at any pitch and any place between its frames.
// Unison plays it up to five times, and warps bend the round of a wave as it is read; those, and hard sync, run at twice the rate.
// All voices of an audio context share one copy of a table: it lies in a map of the audio thread, by its key, for as long as a voice uses it.

/** What the processor is given of a table: a PreparedTable. */
interface Table { key: string; frames: number; stride: number; at: readonly number[]; size: readonly number[]; partials: readonly number[]; data: Float32Array }

/**
 * Wavetable processor. Settings: hz (base frequency), fm (FM amount), pos (position 0–1), pcv (Pos CV amount), smooth (0 plays the nearest frame
 * alone), kind (of warp: 0 none, 1 bend, 2 squeeze, 3 mirror, 4 sync, 5 steps), warp (0–1), wcv (Warp CV amount), sync (1 while something is patched into Sync), uni (1–5 copies), det (how far apart, 0–1), only (a place from 0 to 1 to stay at whatever moves Position, or -1), key (the table to play), tell (1 reports the position while a cable moves it). Assigning `table` hands over a table for all voices.
 * Posts {need: key} when it has waited in vain for a table, and {pos}.
 */
export class WaveDsp {
  p: { hz: number; fm: number; pos: number; pcv: number; smooth: number; only: number; key: string; tell: number; kind: number; warp: number; wcv: number; sync: number; uni: number; det: number; table: Table | undefined };
  /** Set by the host. */
  post?: (msg: object) => void;
  /** Where in its round each copy is. The first is the only one without unison. */
  private readonly phases = [0, 0.38, 0.76, 0.15, 0.53];
  /** How loud each copy is in both outputs, which glide as unison changes: left, right, left, right… */
  private readonly gains = [1, 1, 0, 0, 0, 0, 0, 0, 0, 0];
  /** For each copy, what is still open of the smoothing of its last jump, and for steps, which one it is on and its height. */
  private readonly held5 = [0, 0, 0, 0, 0];
  private readonly steps = [-1, -1, -1, -1, -1];
  private readonly heights = [0, 0, 0, 0, 0];
  /** How far the warp is on, 0 to 1, and the kind it is of: another kind waits until this one has gone down to nothing. */
  private amount = 0;
  private kind = 0;
  /** How much of what is heard comes from the way with warps, 0 to 1. */
  private rich = 0;
  private lastSync = 0;
  /** The mean height of late, left and right. */
  private readonly rest = [0, 0];
  /** The last sums at twice the rate, left and right in turn, for bringing them down to the rate of the output. */
  private readonly past = new Float32Array(128);
  private pastAt = 0;
  private hz = 261.63;
  private place = -1;
  /** The frame played when they are not blended, which changes only as a round begins. */
  private step = 0;
  /** The highest frequency of late, which says how many overtones fit. */
  private peak = 0;
  private table?: Table;
  /** The table before, fading out. */
  private old?: Table;
  private fade = 0;
  /** A table handed over but not yet played, kept so that it is not let go before that. */
  private held?: Table;
  private waited = 0;
  private told = -1;
  private sinceTold = 0;
  private readonly sr: number;
  private readonly bank: Map<string, WeakRef<Table>>;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    const shared = globalThis as unknown as { noiseKitchenTables?: Map<string, WeakRef<Table>> };
    const bank = this.bank = (shared.noiseKitchenTables ??= new Map());
    const hold = (t: Table) => { this.held = t; };
    this.p = {
      hz: 261.63, fm: 0, pos: 0, pcv: 0, smooth: 1, only: -1, key: '', tell: 0, kind: 0, warp: 0, wcv: 0, sync: 0, uni: 1, det: 0.25,
      get table() { return undefined; },
      set table(t: Table | undefined) {
        if (!t) return;
        for (const [k, r] of bank) if (!r.deref()) bank.delete(k);
        const there = bank.get(t.key)?.deref();
        if (!there) bank.set(t.key, new WeakRef(t));
        hold(there ?? t);
      },
    };
  }

  clear() { this.phases[0] = 0; this.old = undefined; this.past.fill(0); this.held5.fill(0); }

  /** Goes over to the table asked for, once it is there. */
  private seek() {
    const key = this.p.key;
    // One table fades in before the next, as they follow each other quickly while a wave is drawn
    if (!key || this.table?.key === key || this.old) return;
    const next = this.held?.key === key ? this.held : this.bank.get(key)?.deref();
    if (next) {
      this.old = this.table; this.fade = this.old ? 1 : 0;
      this.table = next; this.held = undefined; this.waited = 0;
      this.step = Math.min(this.step, next.frames - 1);
      return;
    }
    // Another voice may just have asked for it, so this one does so only after a while, and then again now and then
    if (this.waited++ % 40 === 4) this.post?.({ need: key });
  }

  /** The value of a table at a place in the round, 0 to 1, for its octave k blended with the next by w, and at a frame that may lie between two. */
  private read(t: Table, frame: number, k: number, w: number, phase: number): number {
    const d = t.data, a = Math.min(t.frames - 1, Math.floor(frame)), by = a < t.frames - 1 ? frame - a : 0;
    let sum = 0;
    for (let band = k, part = 1 - w; ; band = k + 1, part = w) {
      const x = phase * t.size[band], j = Math.floor(x), f = x - j;
      // Cubic, through the numbers on both sides
      const c0 = f * (-0.5 + f * (1 - 0.5 * f)), c1 = 1 + f * f * (1.5 * f - 2.5), c2 = f * (0.5 + f * (2 - 1.5 * f)), c3 = f * f * (0.5 * f - 0.5);
      let i = a * t.stride + t.at[band] + j, v = c0 * d[i - 1] + c1 * d[i] + c2 * d[i + 1] + c3 * d[i + 2];
      if (by > 0) { i += t.stride; v += by * (c0 * d[i - 1] + c1 * d[i] + c2 * d[i + 1] + c3 * d[i + 2] - v); }
      sum += part * v;
      if (band > k || w <= 0) return sum;
    }
  }

  /** The same for the table that plays, with the one before while it fades out. */
  private sound(phase: number, k: number, w: number): number {
    const t = this.table!, o = this.old, blend = this.p.smooth >= 0.5, at = phase >= 1 ? 0 : phase;
    const y = this.read(t, blend ? this.place * (t.frames - 1) : this.step, k, w, at);
    if (!o) return y;
    const was = this.place * (o.frames - 1);
    return y + (this.read(o, blend ? was : Math.round(was), k, w, at) - y) * this.fade;
  }

  /** How many times faster than its round a wave is read at most, by the warp as it is. */
  private speed(): number {
    const m = this.amount;
    return this.kind === 1 || this.kind === 2 ? 1 / (1 - 0.875 * m) : this.kind === 3 ? (m > 0 ? 2 : 1) : this.kind === 4 ? 1 + 7 * m : 1;
  }

  /** The most a warp may do at a pitch. The sharp corners it makes would come back as false tones on the highest notes, so there it goes less far. */
  private most(hz: number): number {
    const quick = Math.max(1, 7000 / hz);
    return Math.min(1, this.kind === 4 ? (quick - 1) / 7 : this.kind === 1 || this.kind === 2 ? (1 - 1 / quick) / 0.875 : 1);
  }

  /** The warped wave at a place in the round, without the steps of the fifth kind. */
  private warped(ph: number, k: number, w: number): number {
    const m = this.amount;
    switch (m > 0 ? this.kind : 0) {
      case 1: { // Bend: the first half of the wave goes by ever quicker, the second slower
        const b = 0.5 * (1 - 0.875 * m);
        return this.sound(ph < b ? (0.5 * ph) / b : 0.5 + (0.5 * (ph - b)) / (1 - b), k, w);
      }
      case 2: { const x = ph / (1 - 0.875 * m); return this.sound(x < 1 ? x : 0, k, w); } // Squeeze: the wave early, then rest
      case 3: { const y = this.sound(ph, k, w); return y + m * (this.sound(ph < 0.5 ? 2 * ph : 2 - 2 * ph, k, w) - y); } // Mirror: there and back
      case 4: { const x = ph * (1 + 7 * m); return this.sound(x - Math.floor(x), k, w); } // Sync: begins again with every round, however far it got
      default: return this.sound(ph, k, w);
    }
  }

  /** Moves copy c on by a share of a round and gives its next number. reset: how long ago, in such steps, it was sent back to its start, or -1. Jumps are smoothed over the numbers on both sides (PolyBLEP), so what comes out is one number late. */
  private next(c: number, inc: number, k: number, w: number, reset: number, steps: number, share: number): number {
    const from = this.phases[c];
    let ph = from + inc, jump = 0, ago = 0;
    if (reset >= 0) {
      const at = from + inc * (1 - reset);
      jump = this.warped(0, k, w) - this.warped(at - Math.floor(at), k, w);
      ago = reset;
      ph = inc * reset;
    } else if (ph >= 1) {
      ph -= 1;
      if (this.kind === 4 && this.amount > 0) { const m = 1 + 7 * this.amount; ago = ph / inc; jump = this.sound(0, k, w) - this.sound(m - Math.floor(m), k, w); }
      if (c === 0) this.step = Math.round(this.place * (this.table!.frames - 1));
    }
    if (ph >= 1) ph -= Math.floor(ph);
    this.phases[c] = ph;
    let y = share < 1 ? this.warped(ph, k, w) : 0;
    if (share > 0) {
      // Steps: the wave is looked at only so many times in a round
      const n = Math.floor(ph * steps);
      if (n !== this.steps[c] || reset >= 0) {
        const v = this.sound((n + 0.5) / steps, k, w);
        ago = reset >= 0 ? reset : Math.min(1, (ph * steps - n) / (inc * steps));
        jump = jump * (1 - share) + (v - this.heights[c]) * share;
        this.steps[c] = n; this.heights[c] = v;
      }
      y += (this.heights[c] - y) * share;
    }
    const out = this.held5[c] + (jump / 2) * ago * ago;
    this.held5[c] = y - (jump / 2) * (1 - ago) * (1 - ago);
    return out;
  }

  /** Brings the sums at twice the rate down to the rate of the output: what lies above it is taken out. side: 0 left, 1 right. */
  private halved(side: number): number {
    const HALF = [0.315510, -0.098251, 0.051327, -0.029597, 0.017075, -0.009375, 0.004685, -0.001997, 0.000622], x = this.past, at = (this.pastAt - 34 + 128) & 127;
    let y = 0.5 * x[at + side];
    for (let j = 0; j < 9; j++) { const far = 2 * (2 * j + 1); y += HALF[j] * (x[((at + far) & 127) + side] + x[((at - far + 128) & 127) + side]); }
    return y;
  }

  /** Inputs: V/Oct, FM, Pos, Warp, Sync. Outputs: the wave, ±5 V, whose copies are spread over both. */
  process(ins: ArrayLike<Float32Array>, out: Float32Array, right: Float32Array = out) {
    const PEAK = 5; // volts
    this.seek();
    const table = this.table, p = this.p, sr = this.sr;
    if (!table) { out.fill(0); right.fill(0); return; }
    const voct = ins[0], fm = ins[1], cv = ins[2], wcv = ins[3], sync = p.sync >= 0.5 ? ins[4] : undefined, maxHz = sr * 0.45;
    const glide = 1 - Math.exp(-1 / (0.005 * sr)), slide = 1 - Math.exp(-1 / (0.002 * sr)), fading = 1 / (0.01 * sr), settle = (2 * Math.PI * 6) / sr;
    // Overtones may fold back as long as they land above 18 kHz: leaving them all out would dull the notes below each octave's edge
    const top = Math.max(sr / 2, sr - 18000);
    const bands = table.at.length - 1, phases = this.phases, gains = this.gains;
    // The copies: how far out of tune each is, and its share of both outputs, all of them in each so that one alone will do
    const copies = Math.min(5, Math.max(1, Math.round(p.uni))), tune = [1, 1, 1, 1, 1], goal = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let c = 0; c < copies; c++) {
      const spread = copies > 1 ? (2 * c) / (copies - 1) - 1 : 0, side = copies > 1 ? (Math.min(c, copies - 1 - c) % 2 ? -spread : spread) * 0.8 : 0, a = ((side + 1) * Math.PI) / 4, loud = copies > 1 ? Math.sqrt(2 / copies) : Math.SQRT2;
      tune[c] = Math.pow(2, (spread * p.det * 0.5) / 12);
      goal[2 * c] = loud * Math.cos(a); goal[2 * c + 1] = loud * Math.sin(a);
    }
    let heard = 1;
    for (let c = 1; c < 5; c++) if (goal[2 * c] > 0 || gains[2 * c] > 1e-4 || gains[2 * c + 1] > 1e-4) heard = c + 1;
    const steady = heard === 1 && gains[0] === 1 && gains[1] === 1;
    let most = this.most(this.peak);
    let lastV = 0, ratio = 1, k = 0, w = 0, k2 = 0, w2 = 0, steps = 1, share = 0;
    if (this.place < 0) this.place = p.only >= 0 ? p.only : p.pos;
    for (let i = 0; i < out.length; i++) {
      this.hz += (p.hz - this.hz) * glide;
      const v = (voct ? voct[i] : 0) + (fm ? fm[i] * p.fm : 0);
      if (v !== lastV) { lastV = v; ratio = Math.pow(2, Number.isFinite(v) ? Math.max(-12, Math.min(12, v)) : 0); }
      const f = Math.min(maxHz, Math.max(0.01, this.hz * ratio));
      if (f > this.peak) this.peak = f;
      // The warp, and whether it is needed at all
      const turned = wcv ? wcv[i] : 0, asked = p.kind ? Math.min(most, Math.max(0, p.warp + (Number.isFinite(turned) ? turned / 10 : 0) * p.wcv)) : 0;
      if (asked > 0 || this.amount > 0) {
        this.amount += ((p.kind === this.kind ? asked : 0) - this.amount) * slide;
        if (this.amount < 1e-3 && (p.kind !== this.kind || asked === 0)) { this.amount = 0; this.kind = p.kind; }
      }
      const wants = sync || this.amount > 0 ? 1 : 0;
      if (this.rich !== wants) this.rich = wants ? Math.min(1, this.rich + 2 * fading) : Math.max(0, this.rich - 2 * fading);
      if ((i & 15) === 0) {
        // The highest of late, so that fast FM does not switch overtones on and off
        const x = Math.log2((this.peak * table.partials[0]) / top);
        k = Math.min(bands, Math.max(0, Math.ceil(x)));
        w = k < bands ? Math.max(0, (x - k + 0.25) * 4) : 0;
        if (this.rich > 0) {
          // Read quicker, a wave needs fewer overtones; at twice the rate there is room for more
          const z = x + Math.log2((this.speed() * top) / (1.2 * sr));
          k2 = Math.min(bands, Math.max(0, Math.ceil(z)));
          w2 = k2 < bands ? Math.max(0, (z - k2 + 0.25) * 4) : 0;
          // From 90 steps in a round to 2, but not so many that they come too quickly to be heard as steps
          steps = Math.pow(2, 6.5 - 5.5 * this.amount);
          share = this.kind === 5 && this.amount > 0 ? Math.min(1, this.amount * 20) * Math.min(1, Math.max(0, (0.5 - (steps * this.peak) / sr) / 0.2)) : 0;
        }
        this.peak = Math.max(f, this.peak * 0.995);
        most = this.most(this.peak);
      }
      const moved = cv ? cv[i] : 0, to = p.only >= 0 ? p.only : Math.min(1, Math.max(0, p.pos + (Number.isFinite(moved) ? moved / 10 : 0) * p.pcv));
      this.place += (to - this.place) * slide;
      if (!steady) for (let c = 0; c < 2 * heard; c++) gains[c] = Math.abs(goal[c] - gains[c]) < 1e-5 ? goal[c] : gains[c] + (goal[c] - gains[c]) * glide;
      let l = 0, r = 0;
      if (this.rich > 0) {
        const s = sync ? sync[i] : 0, before = this.lastSync, crossed = before < 0 && s >= 0 ? s / (s - before) : -1; // how long ago, in samples of the output
        this.lastSync = s;
        for (let half = 0; half < 2; half++) {
          // The first of the two numbers is half a sample earlier than the second
          const reset = crossed < 0 ? -1 : half ? (crossed < 0.5 ? 2 * crossed : -1) : crossed >= 0.5 ? 2 * crossed - 1 : -1;
          let a = 0, b = 0;
          for (let c = 0; c < heard; c++) { const y = this.next(c, (f * tune[c]) / (2 * sr), k2, w2, reset, steps, share); a += y * gains[2 * c]; b += y * gains[2 * c + 1]; }
          this.pastAt = (this.pastAt + 2) & 127;
          this.past[this.pastAt] = a; this.past[this.pastAt + 1] = b;
        }
        // A warp may leave the wave more above than below: without this, every note would begin with a thump
        const x = this.halved(0), y = heard > 1 ? this.halved(1) : x;
        this.rest[0] += (x - this.rest[0]) * settle; this.rest[1] += (y - this.rest[1]) * settle;
        l = (x - this.rest[0]) * this.rich;
        r = (y - this.rest[1]) * this.rich;
      } else {
        for (let c = 0; c < heard; c++) {
          phases[c] += (f * tune[c]) / sr;
          if (phases[c] >= 1) { phases[c] -= 1; if (c === 0) this.step = Math.round(this.place * (table.frames - 1)); }
        }
      }
      if (this.rich < 1) for (let c = 0; c < heard; c++) { const y = this.sound(phases[c], k, w) * (1 - this.rich); l += y * gains[2 * c]; r += y * gains[2 * c + 1]; }
      if (this.old && (this.fade -= fading) <= 0) this.old = undefined;
      out[i] = l * PEAK;
      if (right !== out) right[i] = r * PEAK;
    }
    if (p.tell && (this.sinceTold += out.length) >= 2048 && Math.abs(this.place - this.told) > 0.002) {
      this.sinceTold = 0;
      this.post?.({ pos: (this.told = this.place) });
    }
  }
}
