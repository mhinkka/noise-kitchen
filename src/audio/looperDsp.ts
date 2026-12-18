// LOOPER processor: records a phrase, then plays it round and lets you overdub more on top.
// The loop's length is however long the first recording ran.

export type LoopState = 'empty' | 'rec' | 'play' | 'dub' | 'stop';
type Action = 'rec' | 'stop' | 'clear';

/**
 * Inputs: L, R, Rec, Stop, Clear (triggers) and Clock. Outputs: L, R: the input (at the Dry level)
 * plus the loop (at the Level level). Settings: level, dry, fade (how much of the loop survives each
 * overdub pass), rOn and clkOn (whether R and Clock are patched), and recN, stopN, clearN: counters
 * the panel's buttons step, each step one press.
 */
export class LooperDsp {
  p = { level: 1, dry: 1, fade: 1, rOn: 0, clkOn: 0, recN: 0, stopN: 0, clearN: 0 };
  post?: (msg: object) => void;
  private bufL: Float32Array | null = null;
  private bufR: Float32Array | null = null;
  private state: LoopState = 'empty';
  private pos = 0;
  private len = 0;
  private seen = { recN: 0, stopN: 0, clearN: 0 };
  private high = [false, false, false, false];
  /** Actions waiting for the next clock pulse when Clock is patched. */
  private queued: Action[] = [];
  private sinceReport = 0;
  private readonly sr: number;
  /** Longest loop, in samples (60 s). */
  private readonly max: number;
  /** Fade at the loop's seam, so the join does not click, in seconds. */
  private readonly seam = 0.004;
  /** How often the position is reported while running, in samples. */
  private readonly reportEvery = 2048;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.max = Math.round(60 * sampleRate);
  }

  clear() { this.act('clear'); }

  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array) {
    const p = this.p;
    for (const k of ['recN', 'stopN', 'clearN'] as const) {
      if (p[k] !== this.seen[k]) { this.seen[k] = p[k]; this.request(k.slice(0, -1) as Action); }
    }
    const inL = ins[0], inR = p.rOn >= 0.5 ? ins[1] : ins[0];
    const trig = [ins[2], ins[3], ins[4], ins[5]];
    for (let i = 0; i < outL.length; i++) {
      // Trigger inputs: a rise above 1 V, ready again below 0.5 V
      for (let k = 0; k < 4; k++) {
        const v = trig[k] ? trig[k][i] : 0;
        if (!this.high[k] && v > 1) {
          this.high[k] = true;
          if (k === 3) { if (this.queued.length) { for (const a of this.queued) this.act(a); this.queued = []; } }
          else this.request((['rec', 'stop', 'clear'] as const)[k]);
        } else if (this.high[k] && v < 0.5) this.high[k] = false;
      }
      const xl = inL ? inL[i] : 0, xr = inR ? inR[i] : 0;
      let yl = 0, yr = 0;
      const L = this.bufL, R = this.bufR;
      if (L && R) {
        const s = this.state;
        if (s === 'rec') {
          L[this.pos] = xl; R[this.pos] = xr;
          if (++this.pos >= this.max) this.act('rec');
        } else if (s === 'play' || s === 'dub') {
          yl = L[this.pos]; yr = R[this.pos];
          if (s === 'dub') { L[this.pos] = yl * p.fade + xl; R[this.pos] = yr * p.fade + xr; }
          if (++this.pos >= this.len) this.pos = 0;
        }
      }
      outL[i] = xl * p.dry + yl * p.level;
      outR[i] = xr * p.dry + yr * p.level;
    }
    this.sinceReport += outL.length;
    if (this.sinceReport >= this.reportEvery && (this.state === 'rec' || this.state === 'play' || this.state === 'dub')) this.report();
  }

  /** An action from a button or trigger: at once, or at the next clock pulse when Clock is patched. */
  private request(a: Action) {
    if (this.p.clkOn >= 0.5 && a !== 'clear') { if (!this.queued.includes(a)) this.queued.push(a); this.report(); }
    else this.act(a);
  }

  private act(a: Action) {
    const s = this.state;
    if (a === 'clear') { this.state = 'empty'; this.len = 0; this.pos = 0; this.queued = []; }
    else if (a === 'rec') {
      if (s === 'empty') {
        this.bufL ??= new Float32Array(this.max);
        this.bufR ??= new Float32Array(this.max);
        this.pos = 0; this.state = 'rec';
      } else if (s === 'rec') this.closeLoop('play');
      else if (s === 'play') this.state = 'dub';
      else if (s === 'dub') this.state = 'play';
      else if (s === 'stop') { this.pos = 0; this.state = 'dub'; }
    } else if (a === 'stop') {
      if (s === 'rec') this.closeLoop('stop');
      else if (s === 'play' || s === 'dub') { this.state = 'stop'; this.pos = 0; }
      else if (s === 'stop') { this.pos = 0; this.state = 'play'; }
    }
    this.report();
  }

  /** Ends the first recording: its length becomes the loop's, and the seam is faded. */
  private closeLoop(next: LoopState) {
    this.len = Math.max(1, this.pos);
    const n = Math.min(Math.round(this.seam * this.sr), this.len >> 2);
    for (const b of [this.bufL!, this.bufR!]) {
      for (let i = 0; i < n; i++) { const g = i / n; b[i] *= g; b[this.len - 1 - i] *= g; }
    }
    this.pos = 0;
    this.state = next;
  }

  private report() {
    this.sinceReport = 0;
    this.post?.({ state: this.state, pos: this.pos / this.sr, len: (this.state === 'rec' ? this.pos : this.len) / this.sr, queued: this.queued.join(' ') });
  }
}
