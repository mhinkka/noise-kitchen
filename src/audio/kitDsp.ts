/// <reference lib="es2021.weakref" />
// The drum kit's signal processing: the 47 sounds of General MIDI's drum map, all made from the same few parts,
// and samples in place of them.
// This class must stay self-contained (no imports, no outside names): its source text is also
// loaded on its own into an AudioWorklet.

/** Settings of the kit: the knobs of the KIT module, and which of its jacks are patched (0 or 1). */
export interface KitSettings {
  /** Semitones. */ tune: number;
  /** How long the drums ring, as a factor. */ decay: number;
  /** −1 darker to 1 brighter. */ tone: number;
  level: number;
  /** The MIDI note the Gate jack plays at 0 V on V/Oct. */ drum: number;
  /** The drums that sound otherwise than usual (DrumSound in core/types.ts), by their notes. */
  sounds: Readonly<Record<number, { drum?: number; sample?: string; made?: object; tune?: number; decay?: number; gain?: number; pan?: number }>>;
  /** Samples handed over for the drums that play one; those without channels are gone. Reads as none: they are taken in at once. */
  samples: readonly Sample[];
  velOn: number; kickOn: number; snareOn: number; hatsOn: number; percOn: number;
}

/** A sample: its channels, one or two, and their rate. */
interface Sample { id: string; rate: number; channels: Float32Array[] }

/**
 * A drum as the parts it is made of; every part may be left out. All times are the time constants of a fall, in seconds.
 * level: what the sum is multiplied by. bus: 0 kick, 1 snare, 2 hats, 3 the rest. pan: −1 to 1. choke: drums of one group cut each other off.
 */
interface Recipe {
  level: number; bus: number; pan: number; choke?: number;
  /** A sine: frequency, the factor its frequency starts at, how fast that goes to 1, and the fall of its loudness. */
  osc?: [f: number, start: number, sweep: number, decay: number];
  /** Holds the sine at full loudness first, for this long. */ hold?: number;
  /** Wobbles the sine: how fast, in hertz, and how far, as a share of its frequency. */ vibrato?: [rate: number, depth: number];
  /** Drives the sine into a rounder, louder shape. */ drive?: number;
  /** Ringing modes of struck metal, wood or skin. */ modes?: [f: number, amp: number, decay: number][];
  /** Noise, and the six square waves of an analog cymbal: how loud each is going into the filter. */ noise?: number; metal?: number;
  /** What noise and squares go through: 0 low-pass, 1 band-pass, 2 high-pass; its frequency and its sharpness. */ filter?: [mode: number, f: number, q: number];
  /** How loud they are over time: a rise, a fall, and a second, slower fall with its share. */ env?: [attack: number, decay: number, share?: number, slow?: number];
  /** Strikes them again: how many times, how far apart, and how loud each is beside the last. The last one falls with `decay`, the others with a third of the gap. */
  again?: [count: number, gap: number, next: number];
}

/** A drum sounding now. */
interface Voice {
  on: boolean; note: number; bus: number; choke: number; age: number; life: number; gainL: number; gainR: number; gain: number; last: number;
  fade: number; fading: boolean;
  phase: number; step: number; sweep: number; sweepK: number; oscAmp: number; oscK: number; hold: number; vibRate: number; vibDepth: number; drive: number;
  modes: number; c1: Float64Array; c2: Float64Array; y1: Float64Array; y2: Float64Array;
  noise: number; metal: number; mode: number; a1: number; a2: number; a3: number; k: number; s1: number; s2: number;
  attack: number; env: number; envK: number; slow: number; slowK: number; again: number; gap: number; wait: number; next: number; hitAmp: number; lastK: number;
  metalSteps: Float64Array;
  /** The sample it plays in place of all that, where in it, and for the tone how fast its lows follow it and how much is added above them. */
  sample: Sample | null; at: number; lowK: number; lift: number; lastL: number; lastR: number;
}

/**
 * The drum kit. process() takes fifteen input channels. The first eight carry notes from the module, each as one voltage that
 * jumps from 0: the note number plus half its velocity, so that a note lands on its very sample. Then come the jacks: Kick, Snare,
 * Closed and Open triggers, Gate, V/Oct and Vel. It writes the mix in stereo and then kick, snare, hats and the rest.
 */
export class KitDsp {
  /** Current settings; assign fields to change them. */
  p: KitSettings;
  /** Tells which drums were just struck, for the lights on the panel. */
  post?: (msg: object) => void;
  private readonly sr: number;
  private readonly voices: Voice[] = [];
  private readonly lanes = new Float64Array(8);
  private readonly high = [false, false, false, false, false];
  /** What voices that gave way were putting out, at each output, fading away, so that cutting them does not click. */
  private readonly left = new Float64Array(6);
  private readonly leftK: number;
  private readonly fadeK: number;
  private seed = 4711;
  /** The samples of its drums, by id. All kits of an audio context share one copy of each: it lies in a map of the audio thread for as long as a kit has it. */
  private readonly samples = new Map<string, Sample>();
  /** The sounds that the samples kept belong to. */
  private keptFor: object | null = null;
  private struck: number[] = [];

  /** Every drum by its note number. */
  private readonly drums: Record<number, Recipe> = {
    // Bass drums
    35: { level: 0.87, bus: 0, pan: 0, osc: [48, 3, 0.016, 0.2], noise: 0.5, filter: [0, 1800, 0.7], env: [0, 0.006] },
    36: { level: 0.62, bus: 0, pan: 0, osc: [54, 5, 0.011, 0.13], drive: 1.4, noise: 0.7, filter: [2, 1500, 0.7], env: [0, 0.003] },
    // Snares
    37: { level: 0.39, bus: 1, pan: 0.05, modes: [[1720, 0.7, 0.012], [830, 0.6, 0.016], [2650, 0.3, 0.007]], noise: 0.4, filter: [1, 2600, 1], env: [0, 0.006] },
    38: { level: 0.36, bus: 1, pan: 0.05, osc: [186, 1.6, 0.01, 0.05], modes: [[331, 0.45, 0.04]], noise: 0.75, filter: [2, 1400, 0.7], env: [0, 0.05, 0.4, 0.12] },
    39: { level: 0.59, bus: 1, pan: -0.1, noise: 3, filter: [1, 1150, 1.3], env: [0, 0.07], again: [4, 0.011, 0.95] },
    40: { level: 0.39, bus: 1, pan: 0.05, osc: [225, 1.9, 0.012, 0.06], drive: 1.2, noise: 0.9, filter: [2, 2300, 0.7], env: [0, 0.08] },
    // Hi-hats
    42: { level: 0.41, bus: 2, pan: 0.25, choke: 1, noise: 0.5, metal: 0.8, filter: [2, 7000, 0.9], env: [0, 0.022] },
    44: { level: 0.28, bus: 2, pan: 0.25, choke: 1, noise: 0.5, metal: 0.8, filter: [2, 5500, 0.9], env: [0.002, 0.035] },
    46: { level: 0.41, bus: 2, pan: 0.25, choke: 1, noise: 0.5, metal: 0.8, filter: [2, 6500, 0.9], env: [0, 0.06, 0.6, 0.28] },
    // Toms, from the floor up
    41: { level: 0.62, bus: 3, pan: -0.45, osc: [82, 1.7, 0.03, 0.24], modes: [[148, 0.25, 0.07]], noise: 0.5, filter: [0, 1400, 0.7], env: [0, 0.012] },
    43: { level: 0.6, bus: 3, pan: -0.3, osc: [98, 1.7, 0.03, 0.22], modes: [[176, 0.25, 0.065]], noise: 0.5, filter: [0, 1600, 0.7], env: [0, 0.012] },
    45: { level: 0.59, bus: 3, pan: -0.15, osc: [117, 1.7, 0.028, 0.2], modes: [[210, 0.25, 0.06]], noise: 0.5, filter: [0, 1800, 0.7], env: [0, 0.011] },
    47: { level: 0.6, bus: 3, pan: 0.05, osc: [139, 1.7, 0.026, 0.18], modes: [[250, 0.25, 0.055]], noise: 0.5, filter: [0, 2000, 0.7], env: [0, 0.01] },
    48: { level: 0.62, bus: 3, pan: 0.2, osc: [166, 1.7, 0.024, 0.16], modes: [[299, 0.25, 0.05]], noise: 0.5, filter: [0, 2200, 0.7], env: [0, 0.01] },
    50: { level: 0.64, bus: 3, pan: 0.35, osc: [197, 1.7, 0.022, 0.14], modes: [[355, 0.25, 0.045]], noise: 0.5, filter: [0, 2400, 0.7], env: [0, 0.009] },
    // Cymbals
    49: { level: 0.37, bus: 3, pan: -0.4, noise: 1, metal: 0.5, filter: [2, 3000, 0.6], env: [0.001, 0.12, 0.5, 0.75] },
    57: { level: 0.38, bus: 3, pan: 0.45, noise: 1, metal: 0.6, filter: [2, 3800, 0.6], env: [0.001, 0.1, 0.5, 0.6] },
    55: { level: 0.37, bus: 3, pan: -0.2, noise: 1, metal: 0.4, filter: [2, 5000, 0.6], env: [0.001, 0.05, 0.4, 0.2] },
    52: { level: 0.38, bus: 3, pan: 0.5, noise: 0.7, metal: 1.2, filter: [1, 3600, 0.6], env: [0.001, 0.09, 0.5, 0.42] },
    51: { level: 0.32, bus: 3, pan: 0.4, modes: [[3170, 0.5, 0.2], [4730, 0.35, 0.16], [5960, 0.3, 0.12]], noise: 0.25, metal: 0.4, filter: [2, 6800, 0.7], env: [0, 0.04, 0.4, 0.5] },
    59: { level: 0.3, bus: 3, pan: 0.5, modes: [[2740, 0.5, 0.18], [4110, 0.35, 0.15], [5480, 0.3, 0.1]], noise: 0.35, metal: 0.45, filter: [2, 5600, 0.7], env: [0, 0.05, 0.5, 0.4] },
    53: { level: 0.23, bus: 3, pan: 0.4, modes: [[1046, 0.5, 0.35], [1760, 0.5, 0.4], [2610, 0.45, 0.35], [3920, 0.35, 0.25], [5270, 0.2, 0.15]], metal: 0.1, filter: [2, 6500, 0.7], env: [0, 0.2] },
    // Hand percussion
    54: { level: 0.24, bus: 3, pan: 0.2, modes: [[6630, 0.3, 0.05], [8190, 0.35, 0.06], [9740, 0.3, 0.05]], noise: 0.6, filter: [2, 6800, 0.9], env: [0.001, 0.05], again: [2, 0.03, 1.2] },
    56: { level: 0.27, bus: 3, pan: 0.1, modes: [[562, 0.8, 0.07], [845, 0.75, 0.08], [1686, 0.3, 0.035], [2535, 0.25, 0.03], [3390, 0.15, 0.02]] },
    58: { level: 0.86, bus: 3, pan: -0.3, noise: 2.5, filter: [1, 2700, 5], env: [0, 0.02], again: [24, 0.024, 0.9] },
    60: { level: 0.38, bus: 3, pan: 0.3, osc: [420, 1.15, 0.012, 0.055], modes: [[669, 0.35, 0.03], [960, 0.2, 0.016]], noise: 0.4, filter: [1, 2400, 0.8], env: [0, 0.004] },
    61: { level: 0.41, bus: 3, pan: 0.2, osc: [312, 1.15, 0.014, 0.075], modes: [[497, 0.35, 0.035], [714, 0.2, 0.018]], noise: 0.35, filter: [1, 1900, 0.8], env: [0, 0.004] },
    62: { level: 0.39, bus: 3, pan: -0.2, osc: [338, 1.1, 0.01, 0.02], modes: [[540, 0.4, 0.014]], noise: 0.9, filter: [1, 1700, 0.8], env: [0, 0.006] },
    63: { level: 0.46, bus: 3, pan: -0.2, osc: [296, 1.12, 0.014, 0.12], modes: [[471, 0.3, 0.05], [676, 0.2, 0.025]], noise: 0.4, filter: [1, 1800, 0.8], env: [0, 0.004] },
    64: { level: 0.44, bus: 3, pan: -0.3, osc: [212, 1.12, 0.016, 0.15], modes: [[338, 0.3, 0.06], [485, 0.2, 0.03]], noise: 0.35, filter: [1, 1400, 0.8], env: [0, 0.004] },
    65: { level: 0.31, bus: 3, pan: 0.35, osc: [405, 1.2, 0.01, 0.1], modes: [[645, 0.45, 0.09], [931, 0.35, 0.07], [1260, 0.25, 0.05]], noise: 0.5, filter: [2, 2500, 0.7], env: [0, 0.015] },
    66: { level: 0.3, bus: 3, pan: 0.25, osc: [282, 1.2, 0.012, 0.13], modes: [[449, 0.45, 0.11], [648, 0.35, 0.08], [877, 0.25, 0.06]], noise: 0.45, filter: [2, 2200, 0.7], env: [0, 0.015] },
    67: { level: 0.27, bus: 3, pan: -0.35, modes: [[932, 0.8, 0.1], [2545, 0.45, 0.06], [4480, 0.2, 0.03]] },
    68: { level: 0.28, bus: 3, pan: -0.35, modes: [[693, 0.8, 0.12], [1890, 0.45, 0.07], [3330, 0.2, 0.035]] },
    69: { level: 0.36, bus: 3, pan: 0.3, noise: 1, filter: [2, 7000, 0.8], env: [0.012, 0.035] },
    70: { level: 0.36, bus: 3, pan: 0.4, noise: 1, filter: [2, 5200, 0.9], env: [0.006, 0.016] },
    71: { level: 0.19, bus: 3, pan: 0.2, choke: 2, osc: [2350, 0.9, 0.01, 0.02], hold: 0.1, vibrato: [38, 0.03], noise: 0.4, filter: [1, 2350, 3], env: [0.004, 0.07] },
    72: { level: 0.18, bus: 3, pan: 0.2, choke: 2, osc: [2350, 0.9, 0.01, 0.04], hold: 0.42, vibrato: [34, 0.035], noise: 0.4, filter: [1, 2350, 3], env: [0.004, 0.25] },
    73: { level: 0.38, bus: 3, pan: -0.15, choke: 3, noise: 2, filter: [1, 3300, 2.5], env: [0, 0.006], again: [9, 0.008, 1.03] },
    74: { level: 0.29, bus: 3, pan: -0.15, choke: 3, noise: 2, filter: [1, 2900, 2.5], env: [0, 0.012], again: [28, 0.013, 1.01] },
    75: { level: 0.42, bus: 3, pan: -0.1, modes: [[2480, 1, 0.022], [4960, 0.15, 0.008]] },
    76: { level: 0.38, bus: 3, pan: 0.15, modes: [[1080, 1, 0.022], [2710, 0.3, 0.01]] },
    77: { level: 0.38, bus: 3, pan: 0.15, modes: [[770, 1, 0.028], [1930, 0.3, 0.012]] },
    78: { level: 0.25, bus: 3, pan: -0.25, choke: 4, osc: [610, 0.62, 0.03, 0.035], hold: 0.04, drive: 1.5, noise: 0.15, filter: [1, 1200, 1], env: [0.004, 0.04] },
    79: { level: 0.25, bus: 3, pan: -0.25, choke: 4, osc: [430, 1.75, 0.07, 0.07], hold: 0.14, drive: 1.5, noise: 0.15, filter: [1, 900, 1], env: [0.004, 0.1] },
    80: { level: 0.17, bus: 3, pan: 0.3, choke: 5, modes: [[4120, 0.5, 0.03], [5290, 0.6, 0.035], [8010, 0.4, 0.025], [11200, 0.2, 0.015]] },
    81: { level: 0.16, bus: 3, pan: 0.3, choke: 5, modes: [[4120, 0.45, 0.6], [4145, 0.3, 0.55], [5290, 0.6, 0.65], [8010, 0.4, 0.4], [11200, 0.2, 0.2]] },
  };

  /** Makes a kit for sample rate sr. */
  constructor(sr: number) {
    this.sr = sr;
    const shared = globalThis as unknown as { noiseKitchenDrums?: Map<string, WeakRef<Sample>> }, bank = (shared.noiseKitchenDrums ??= new Map()), mine = this.samples;
    this.p = {
      tune: 0, decay: 1, tone: 0, level: 1, drum: 60, sounds: {}, velOn: 0, kickOn: 0, snareOn: 0, hatsOn: 0, percOn: 0,
      get samples() { return []; },
      set samples(given: readonly Sample[]) {
        for (const [id, r] of bank) if (!r.deref()) bank.delete(id);
        for (const s of given) {
          if (!s.channels.length) { mine.delete(s.id); bank.delete(s.id); continue; }
          const there = bank.get(s.id)?.deref();
          if (!there) bank.set(s.id, new WeakRef(s));
          mine.set(s.id, there ?? s);
        }
      },
    };
    this.leftK = Math.exp(-1 / (0.002 * sr));
    this.fadeK = Math.exp(-1 / (0.004 * sr));
    for (let i = 0; i < 16; i++) {
      this.voices.push({
        on: false, note: 0, bus: 0, choke: 0, age: 0, life: 0, gainL: 0, gainR: 0, gain: 0, last: 0, fade: 1, fading: false,
        phase: 0, step: 0, sweep: 0, sweepK: 0, oscAmp: 0, oscK: 0, hold: 0, vibRate: 0, vibDepth: 0, drive: 0,
        modes: 0, c1: new Float64Array(6), c2: new Float64Array(6), y1: new Float64Array(6), y2: new Float64Array(6),
        noise: 0, metal: 0, mode: 0, a1: 0, a2: 0, a3: 0, k: 0, s1: 0, s2: 0,
        attack: 0, env: 0, envK: 0, slow: 0, slowK: 0, again: 0, gap: 0, wait: 0, next: 0, hitAmp: 0, lastK: 0,
        metalSteps: new Float64Array(6), sample: null, at: 0, lowK: 0, lift: 0, lastL: 0, lastR: 0,
      });
    }
  }

  /** Silences every drum at once. */
  clear() {
    for (const v of this.voices) v.on = false;
    this.left.fill(0);
  }

  /** Strikes a drum: a MIDI note, and how hard, 0–1. Notes without a drum do nothing. */
  strike(note: number, vel: number) {
    const own = this.drums[note];
    if (!own || !(vel > 0)) return;
    // Another drum's sound may be chosen for it. Its output, what it cuts off, and its usual place stay its own
    const as = this.p.sounds[note] ?? {}, d = this.drums[as.drum ?? note] ?? own, choke = own.choke ?? 0;
    if (choke) for (const o of this.voices) if (o.on && o.choke === choke) o.fading = true;
    // A free voice, or else the one that has sounded longest
    let v = this.voices[0];
    for (const o of this.voices) {
      if (!o.on) { v = o; break; }
      if (o.age > v.age) v = o;
    }
    if (v.on) this.cut(v);
    const { sr, p } = this, tune = 2 ** ((p.tune + (as.tune ?? 0)) / 12), long = p.decay * (as.decay ?? 1), bright = 2 ** p.tone;
    const top = 0.45 * sr, fall = (s: number) => Math.exp(-1 / (Math.max(0.0005, s) * sr));
    let life = 0;
    v.on = true; v.note = note; v.bus = own.bus; v.choke = choke; v.age = 0; v.fade = 1; v.fading = false;
    v.sample = null;
    v.gain = d.level * (as.gain ?? 1) * vel ** 1.4;
    // From its usual place, as far as the side at 1 or -1
    const to = as.pan ?? 0, pan = own.pan + to * (to < 0 ? 1 + own.pan : 1 - own.pan);
    v.gainL = Math.cos((pan + 1) * Math.PI / 4) * Math.SQRT2; v.gainR = Math.sin((pan + 1) * Math.PI / 4) * Math.SQRT2;
    const sample = as.sample === undefined ? undefined : this.samples.get(as.sample);
    if (sample) {
      // One made of an instrument was recorded after its AUDIO, whose usual Level is 60%, and goes through that of the kit too: that much louder, it is as on its own track
      this.begin(v, sample, tune, long, (as.made ? 1.67 : 0.8) * (as.gain ?? 1) * vel ** 1.4);
      this.struck.push(note);
      return;
    }
    v.oscAmp = 0;
    if (d.osc) {
      const [f, start, sweep, decay] = d.osc;
      v.phase = 0; v.step = f * tune / sr; v.sweep = start - 1; v.sweepK = fall(sweep); v.oscAmp = 1; v.oscK = fall(decay * long);
      v.hold = (d.hold ?? 0) * long * sr; v.drive = d.drive ?? 0;
      v.vibRate = (d.vibrato?.[0] ?? 0) / sr; v.vibDepth = d.vibrato?.[1] ?? 0;
      life = (d.hold ?? 0) * long + decay * long * 7;
    }
    v.modes = d.modes?.length ?? 0;
    for (let i = 0; i < v.modes; i++) {
      const [f, a, decay] = d.modes![i], w = 2 * Math.PI * Math.min(top, f * tune) / sr, r = fall(decay * long);
      const amp = f * tune > top ? 0 : a * (f / 1500) ** (p.tone * 0.5);
      // A decaying sine by recursion, from where it is at 0
      v.c1[i] = 2 * r * Math.cos(w); v.c2[i] = r * r;
      v.y1[i] = -amp * Math.sin(w) / r; v.y2[i] = -amp * Math.sin(2 * w) / (r * r);
      life = Math.max(life, decay * long * 7);
    }
    v.noise = d.noise ?? 0; v.metal = d.metal ?? 0;
    if (d.filter && d.env) {
      const [mode, f, q] = d.filter, [attack, decay, share = 0, slow = 0] = d.env, [count, gap, next] = d.again ?? [1, 0, 1];
      const g = Math.tan(Math.PI * Math.min(top, f * tune ** 0.5 * bright) / sr);
      v.mode = mode; v.k = 1 / q; v.a1 = 1 / (1 + g * (g + v.k)); v.a2 = g * v.a1; v.a3 = g * v.a2; v.s1 = 0; v.s2 = 0;
      v.attack = attack * sr; v.env = 1 - share; v.slow = share; v.slowK = fall(slow * long); v.lastK = fall(decay * long);
      v.again = count - 1; v.gap = v.wait = Math.round(gap * sr); v.next = next; v.hitAmp = 1; v.envK = v.again ? fall(gap / 3) : v.lastK;
      life = Math.max(life, attack + Math.max(decay, slow) * long * 7 + count * gap);
      const lows = [205.3, 304.4, 369.6, 522.7, 540, 800];
      for (let i = 0; i < 6; i++) v.metalSteps[i] = lows[i] * tune / sr;
    }
    v.life = Math.ceil(life * sr);
    this.struck.push(note);
  }

  /** Has a voice play a sample. It cannot ring longer than it is, but fades sooner the shorter `long` is. */
  /** The frequency a drum of its own is heard at with all knobs in the middle, or undefined for one of noise, with no clear note. */
  frequencyOf(note: number): number | undefined {
    const d = this.drums[note];
    return d?.osc?.[0] ?? (d?.noise ? undefined : d?.modes?.[0][0]);
  }

  private begin(v: Voice, s: Sample, tune: number, long: number, gain: number) {
    const { sr, p } = this, follow = (f: number) => 1 - Math.exp(-2 * Math.PI * Math.min(0.45 * sr, f) / sr);
    v.sample = s; v.at = 0; v.step = s.rate / sr * tune; v.gain = gain; v.s1 = 0; v.s2 = 0; v.lastL = 0; v.lastR = 0;
    v.life = Math.ceil(s.channels[0].length / v.step);
    v.env = 1; v.envK = long < 1 ? Math.exp(-4 * (1 - long) / (long * v.life)) : 1;
    // Darker, only what is below a frequency is left; brighter, what is above one is made louder
    v.lift = p.tone > 0 ? 1.5 * p.tone : 0;
    v.lowK = p.tone < 0 ? follow(16000 * 2 ** (4 * p.tone)) : p.tone > 0 ? follow(3000) : 0;
  }

  /** Ends a voice in the middle of its sound: what it was putting out fades from there. */
  private cut(v: Voice) {
    v.on = false;
    this.left[2 + v.bus] += v.last;
    if (this.own(v.bus)) return;
    this.left[0] += v.sample ? v.lastL : v.last * v.gainL;
    this.left[1] += v.sample ? v.lastR : v.last * v.gainR;
  }

  /** Whether an output has drums to itself: they then leave the mix. */
  private own(bus: number) { return [this.p.kickOn, this.p.snareOn, this.p.hatsOn, this.p.percOn][bus] >= 0.5; }

  /** White noise, −1 to 1. */
  private white() {
    let s = this.seed;
    s ^= s << 13; s ^= s >>> 17; s ^= s << 5;
    this.seed = s >>> 0;
    return this.seed / 2147483648 - 1;
  }

  /** Strikes what the inputs ask for at sample i. */
  private listen(ins: ArrayLike<Float32Array>, i: number) {
    for (let c = 0; c < 8; c++) {
      const x = ins[c] ? ins[c][i] : 0;
      if (x === this.lanes[c]) continue;
      this.lanes[c] = x;
      if (x >= 1) this.strike(Math.floor(x), Math.min(1, (x - Math.floor(x)) * 2));
    }
    const { p } = this;
    for (let c = 0; c < 5; c++) {
      const x = ins[8 + c] ? ins[8 + c][i] : 0;
      if (this.high[c]) { if (x <= 0.1) this.high[c] = false; continue; }
      if (x < 1) continue;
      this.high[c] = true;
      const note = c < 4 ? [36, 38, 42, 46][c] : Math.round(p.drum + 12 * (ins[13] ? ins[13][i] : 0));
      this.strike(note, p.velOn ? Math.max(0, Math.min(1, (ins[14] ? ins[14][i] : 0) / 10)) : 0.8);
    }
  }

  /** Processes one block; see the class for what goes in and out. */
  process(ins: ArrayLike<Float32Array>, outL: Float32Array, outR: Float32Array, more: Float32Array[]) {
    const n = outL.length, outs = [outL, outR, ...more];
    if (this.keptFor !== this.p.sounds) this.letGo();
    for (const o of outs) o.fill(0);
    // Strikes cut the block into stretches, so that a drum begins on its very sample
    let from = 0;
    for (let i = 0; i < n; i++) {
      if (!this.changed(ins, i)) continue;
      this.render(outs, from, i);
      this.listen(ins, i);
      from = i;
    }
    this.render(outs, from, n);
    const g = this.p.level * 5;
    for (const o of outs) for (let i = 0; i < n; i++) o[i] *= g;
    if (this.struck.length) { this.post?.({ struck: this.struck }); this.struck = []; }
  }

  /** Lets go of the samples that no drum plays any more. */
  private letGo() {
    this.keptFor = this.p.sounds;
    const used = new Set(Object.values(this.p.sounds).map(s => s.sample));
    for (const id of [...this.samples.keys()]) if (!used.has(id)) this.samples.delete(id);
  }

  /** Whether any input that can strike a drum moved at sample i. */
  private changed(ins: ArrayLike<Float32Array>, i: number) {
    for (let c = 0; c < 8; c++) if ((ins[c] ? ins[c][i] : 0) !== this.lanes[c]) return true;
    for (let c = 0; c < 5; c++) {
      const x = ins[8 + c] ? ins[8 + c][i] : 0;
      if (this.high[c] ? x <= 0.1 : x >= 1) return true;
    }
    return false;
  }

  /** Adds what every voice sounds from one sample to another. */
  private render(outs: Float32Array[], from: number, to: number) {
    if (to <= from) return;
    this.left.forEach((left, o) => {
      if (Math.abs(left) < 1e-6) return;
      for (let i = from; i < to; i++) outs[o][i] += left *= this.leftK;
      this.left[o] = left;
    });
    for (const v of this.voices) {
      if (!v.on) continue;
      if (v.sample) { this.renderSample(v, v.sample, outs, from, to); continue; }
      const bus = outs[2 + v.bus], mixed = !this.own(v.bus), outL = outs[0], outR = outs[1];
      for (let i = from; i < to; i++) {
        let x = 0;
        if (v.oscAmp > 0) {
          let f = v.step * (1 + v.sweep);
          if (v.vibDepth) f *= 1 + v.vibDepth * Math.sin(2 * Math.PI * v.vibRate * v.age);
          let s = Math.sin(2 * Math.PI * v.phase);
          if (v.drive) s = Math.tanh(s * v.drive) / Math.tanh(v.drive);
          x += s * v.oscAmp;
          v.phase += f;
          if (v.phase >= 1) v.phase -= 1;
          v.sweep *= v.sweepK;
          if (v.hold > 0) v.hold--; else v.oscAmp *= v.oscK;
        }
        for (let m = 0; m < v.modes; m++) {
          const y = v.c1[m] * v.y1[m] - v.c2[m] * v.y2[m];
          v.y2[m] = v.y1[m]; v.y1[m] = y;
          x += y;
        }
        if (v.noise || v.metal) {
          let s = v.noise ? this.white() * v.noise : 0;
          if (v.metal) {
            let sq = 0;
            for (let m = 0; m < 6; m++) {
              const t = v.age * v.metalSteps[m];
              sq += t - Math.floor(t) < 0.5 ? 1 : -1;
            }
            s += sq * v.metal / 3;
          }
          const v3 = s - v.s2, v1 = v.a1 * v.s1 + v.a2 * v3, v2 = v.s2 + v.a2 * v.s1 + v.a3 * v3;
          v.s1 = 2 * v1 - v.s1; v.s2 = 2 * v2 - v.s2;
          const y = v.mode === 0 ? v2 : v.mode === 1 ? v1 * v.k : s - v.k * v1 - v2;
          if (v.again && --v.wait <= 0) {
            v.wait = v.gap; v.hitAmp *= v.next; v.env = v.hitAmp;
            if (!--v.again) v.envK = v.lastK;
          }
          x += y * (v.env + v.slow) * (v.age < v.attack ? v.age / v.attack : 1);
          v.env *= v.envK; v.slow *= v.slowK;
        }
        x *= v.gain * v.fade;
        if (v.fading && (v.fade *= this.fadeK) < 1e-3) v.on = false;
        bus[i] += v.last = x;
        if (mixed) { outL[i] += x * v.gainL; outR[i] += x * v.gainR; }
        if (++v.age >= v.life) v.on = false;
        if (!v.on) break;
      }
    }
  }

  /** Adds what a voice that plays a sample sounds. Both sides stay apart in the mix, and are one at the output of its own. */
  private renderSample(v: Voice, { channels: [l, r = l] }: Sample, outs: Float32Array[], from: number, to: number) {
    const [outL, outR] = outs, bus = outs[2 + v.bus], mixed = !this.own(v.bus), end = l.length - 1;
    for (let i = from; i < to; i++) {
      const n = Math.floor(v.at), part = v.at - n;
      if (n >= end) { v.on = false; break; }
      let x = l[n] + (l[n + 1] - l[n]) * part, y = r[n] + (r[n + 1] - r[n]) * part;
      if (v.lowK) {
        v.s1 += (x - v.s1) * v.lowK; v.s2 += (y - v.s2) * v.lowK;
        x = v.lift ? x + v.lift * (x - v.s1) : v.s1; y = v.lift ? y + v.lift * (y - v.s2) : v.s2;
      }
      const g = v.gain * v.fade * v.env;
      x *= g; y *= g;
      v.at += v.step; v.env *= v.envK; v.age++;
      if (v.fading && (v.fade *= this.fadeK) < 1e-3) v.on = false;
      bus[i] += v.last = (x + y) / 2;
      v.lastL = x * v.gainL; v.lastR = y * v.gainR;
      if (mixed) { outL[i] += v.lastL; outR[i] += v.lastR; }
      if (!v.on) break;
    }
  }
}
