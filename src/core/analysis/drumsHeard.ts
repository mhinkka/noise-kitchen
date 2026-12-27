// The drums in a recording of music: when a kick, a snare or clap and a hi-hat are struck, and how hard. First every moment at which anything starts is
// found, and then at each of them what the drums do that notes do not: a kick swells in the lows and is gone from the range above within a tenth of a
// second, a snare leaves noise all over the middle after its stroke, and a hi-hat lifts everything at the top at once. See decision 160.
import { Spectrum } from './fft';

/** The drums that are told apart. */
export type DrumKind = 'kick' | 'snare' | 'closed' | 'open';
/** A drum struck. at: when, in seconds; vel: how hard, 0 to 1; by: how clearly it is one, 1 being just enough. */
export interface DrumHit { at: number; drum: DrumKind; vel: number; by: number }

/** The sample rate that is enough: a higher one is thinned out first. */
const ENOUGH = 22050;
/** The time between two looks for what starts, in samples, and the lengths of a look, for the middle and the highs and for the lows. */
const HOP = 128, SHORT = 512, LONG = 1024;
/** How long before and after a stroke is looked at, in seconds: before it, on it, when only what holds on is left, when a kick is gone from the range above the lows, and when a closed hi-hat is over. */
const BEFORE = -0.03, ON = 0.01, AFTER = 0.05, GONE = 0.1, OVER = 0.15;
/** The least time between two strokes, in seconds. */
const APART = 0.04;
/** How far above the usual a moment must start something. */
const STARTS = 1.5;
/** What is as good as silent, as an amplitude. */
const SILENT = 3e-5;

/** The ranges the drums are known by, in Hz. */
const LOWS = [40, 110], DEEP = [40, 75], ABOVE = [90, 260], MIDDLE = [1000, 6000], NOISE = [1500, 6000], TOP = [7000, 10800];

/** What a drum must do to count as one, in dB: how much a kick rises and drops together, at most so much of each, how far below the strongest kicks it may be, how much deeper than the range above, and how far over the middle the lows of the strongest are at least; how much of the middle a snare lifts on its stroke and leaves lifted, and how even (0 to 1) that is; how much of the top a hi-hat lifts, how even that is, and how far below the middle it may lie. */
const KICK = 14, MOST_RISE = 25, MOST_DROP = 20, KICK_BELOW = 5.5, DEEPEST = -2, OVER_MIDDLE = 6;
/** A kick with nothing else in the lows, which is one also where the music is much quieter than elsewhere: how much it rises and drops at least, how much less deep than the range above it may be, and how far below the strongest of such, in dB. */
const ALONE = { rise: 20, drop: 15, deep: -8, below: 8 };
const STROKE = 3, LEFT = 4.5, EVEN = 0.16, TOP_LEFT = 1.5, TILT = 17;
const LIFTED = 5, NOISY = 0.3, DULL = -26;
/** What share of what the clearest snares and hi-hats of the recording do the others must do. */
const SHARE_SNARE = 0.45, SHARE_HAT = 0.3;
/** How far an open hi-hat may have fallen when a closed one is over, in dB. */
const RINGS = 9;

const db = (v: number) => 20 * Math.log10(v + SILENT);
/** The value that a share of all is below. */
export function levelOf(all: ArrayLike<number>, share: number): number {
  const v = Float64Array.from(all).sort();
  return v[Math.min(v.length - 1, Math.floor(v.length * share))] ?? 0;
}

/** The spectra of one moment. */
interface Look { high: Float32Array; low: Float32Array }

/** What happens at a moment something starts, in dB but for how even a range is, from 0 to 1. */
export interface Stroke { at: number; rise: number; drop: number; low: number; stroke: number; left: number; even: number; noise: number; top: number; topLevel: number; topFall: number; topEven: number; midLevel: number; deep: number; topLeft: number; noiseTilt: number }

class Drums {
  private readonly short = new Spectrum(SHORT);
  private readonly long = new Spectrum(LONG);
  constructor(private readonly x: Float32Array, private readonly rate: number) {}

  /** The moments at which anything starts, in seconds. */
  starts(progress?: (done: number) => void): number[] {
    const { short, x, rate } = this, n = Math.floor(x.length / HOP), flux = new Float32Array(n), amps = new Float32Array(short.bins);
    // Beside the three looks before it, as one of them alone may lie in a dip
    const past = Array.from({ length: 4 }, () => new Float32Array(short.bins));
    for (let t = 0; t < n; t++) {
      short.amplitudes(x, t * HOP - SHORT / 2, amps);
      const now = past[t % 4], a = past[(t + 1) % 4], b = past[(t + 2) % 4];
      let v = 0;
      for (let k = 1; k < amps.length; k++) { const l = Math.log(1 + 300 * amps[k]); v += Math.max(0, l - Math.max(a[k], b[k])); now[k] = l; }
      flux[t] = v;
      if (progress && t % 2000 === 0) progress(t / n);
    }
    const least = levelOf(flux, 0.5) * STARTS + 1e-3, near = Math.round((APART * rate) / HOP), out: number[] = [];
    for (let t = 0; t < n; t++) {
      let top = flux[t] > least;
      for (let k = Math.max(0, t - near); k <= Math.min(n - 1, t + near) && top; k++) top = flux[k] < flux[t] || k === t || (k > t && flux[k] === flux[t]);
      if (top) out.push((t * HOP) / rate);
    }
    return out;
  }

  private look(at: number): Look {
    const { short, long, x, rate } = this, i = Math.round(at * rate);
    return { high: short.amplitudes(x, i - SHORT / 2, new Float32Array(short.bins)), low: long.amplitudes(x, i - LONG / 2, new Float32Array(long.bins)) };
  }
  private bins(m: Float32Array, [from, to]: readonly number[]) { const step = this.rate / 2 / (m.length - 1); return m.subarray(Math.ceil(from / step), Math.floor(to / step) + 1); }
  /** How loud a range is, in dB. */
  private level(m: Float32Array, range: readonly number[]) { const v = this.bins(m, range); return db(Math.sqrt(v.reduce((s, a) => s + a * a, 0) / v.length)); }
  /** How much nearly two thirds of a range rose at least, in dB: noise lifts all of it, a note only its harmonics. */
  private lifted(was: Float32Array, now: Float32Array, range: readonly number[]) { const a = this.bins(was, range), b = this.bins(now, range); return levelOf(b.map((v, i) => db(v) - db(a[i])), 0.35); }
  /** How even a range is: near 0 for a few tones, a half or so for noise. */
  private evenness(m: Float32Array, range: readonly number[]) {
    const v = this.bins(m, range);
    let logs = 0, sum = 0;
    for (const a of v) { logs += Math.log(a * a + 1e-12); sum += a * a; }
    return Math.exp(logs / v.length) / (sum / v.length + 1e-12);
  }

  /** Listens to one moment. */
  stroke(at: number): Stroke {
    const was = this.look(at + BEFORE), on = this.look(at + ON), after = this.look(at + AFTER), gone = this.look(at + GONE), over = this.look(at + OVER), topLevel = this.level(on.high, TOP);
    return {
      at, rise: this.level(on.low, LOWS) - this.level(was.low, LOWS), drop: this.level(on.low, ABOVE) - this.level(gone.low, ABOVE), low: this.level(after.low, LOWS),
      stroke: this.lifted(was.high, on.high, MIDDLE), left: this.lifted(was.high, after.high, MIDDLE), even: this.evenness(after.high, NOISE), noise: this.level(after.high, NOISE),
      top: this.lifted(was.high, on.high, TOP), topLevel, topFall: topLevel - this.level(over.high, TOP), topEven: this.evenness(on.high, TOP), midLevel: this.level(on.high, MIDDLE), deep: this.level(after.low, DEEP) - this.level(after.low, ABOVE),
      topLeft: this.lifted(was.high, after.high, TOP), noiseTilt: this.level(after.high, NOISE) - this.level(after.high, TOP),
    };
  }
}

/** Over how many dB a stroke is a tenth as hard: 20 as it is, more where what else sounds hides how soft it is. */
const AS_HEARD = 20, HIDDEN_BY = 26;
/** How hard strokes are, from how loud each is, in dB: the loud ones near the top of what a drum plays. */
const strength = (level: number, loud: number, over: number) => Math.round(100 * Math.min(1, Math.max(0.15, 0.85 * 10 ** ((level - loud) / over)))) / 100;

/** Every moment at which something starts, with what happens there. */
export function strokesOf(sound: Float32Array, soundRate: number, progress?: (done: number) => void): Stroke[] {
  const by = Math.max(1, Math.round(soundRate / ENOUGH)), x = by === 1 ? sound : Float32Array.from({ length: Math.floor(sound.length / by) }, (_, i) => { let v = 0; for (let k = 0; k < by; k++) v += sound[i * by + k]; return v / by; });
  const drums = new Drums(x, soundRate / by);
  return drums.starts(progress).map(at => drums.stroke(at));
}

/** How weak a drum may be to be told of at all: such ones count only where the pattern speaks for them. */
const WEAK = 0.4;

/** Finds the drums, also those that are not sure to be any (`by` under 1). x: one channel; rate: samples a second. progress: told how much is done, from 0 to 1. */
export function drumsIn(sound: Float32Array, soundRate: number, progress?: (done: number) => void): DrumHit[] {
  const all = strokesOf(sound, soundRate, progress), out: DrumHit[] = [];
  const add = (drum: (s: Stroke) => DrumKind, clear: (s: Stroke) => number, level: (s: Stroke) => number, over = HIDDEN_BY) => {
    const some = all.map(s => ({ s, by: clear(s) })).filter(o => o.by >= WEAK), loud = levelOf(some.filter(o => o.by >= 1).map(o => level(o.s)), 0.8);
    for (const { s, by: b } of some) out.push({ at: s.at, drum: drum(s), vel: strength(level(s), loud, over), by: b });
  };
  const kick = (s: Stroke) => (Math.min(MOST_RISE, Math.max(0, s.rise)) + Math.min(MOST_DROP, Math.max(0, s.drop))) / KICK, loudest = levelOf(all.filter(s => kick(s) >= 1).map(s => s.low), 0.8), middle = levelOf(all.map(s => s.midLevel), 0.5);
  // Where a bass plays, it is what is loud in the lows, so a kick without one is measured by others like it: a break of drums alone is quieter
  const alone = (s: Stroke) => s.rise >= ALONE.rise && s.drop >= ALONE.drop && s.deep >= ALONE.deep && s.low >= middle, usual = levelOf(all.filter(alone).map(s => s.low), 0.8);
  const quiet = (s: Stroke) => s.low < loudest - KICK_BELOW && alone(s) && s.low >= usual - ALONE.below;
  for (const s of all) if (quiet(s)) out.push({ at: s.at, drum: 'kick', vel: strength(s.low, usual, HIDDEN_BY), by: kick(s) });
  add(() => 'kick', s => (!quiet(s) && loudest >= middle + OVER_MIDDLE && s.low >= loudest - KICK_BELOW && s.deep >= DEEPEST ? kick(s) : 0), s => s.low);
  // How hard a snare is struck is told by the stroke itself: the noise it leaves is much the same for a soft tap
  const maybe = all.filter(s => s.stroke >= STROKE && s.left >= LEFT && s.even >= EVEN && s.topLeft >= TOP_LEFT && s.noiseTilt <= TILT), snare = Math.max(LEFT, SHARE_SNARE * levelOf(maybe.map(s => s.left), 0.8));
  add(() => 'snare', s => (s.topLeft < TOP_LEFT || s.noiseTilt > TILT ? 0 : Math.min(s.left / snare, s.even / EVEN, s.stroke / STROKE)), s => s.midLevel, AS_HEARD);
  const top = (s: Stroke) => (s.topLevel - s.midLevel < DULL ? 0 : Math.min(s.top, (s.topEven / NOISY) * LIFTED)), hat = Math.max(LIFTED, SHARE_HAT * levelOf(all.map(top).filter(v => v >= LIFTED), 0.8));
  add(s => (s.topFall < RINGS ? 'open' : 'closed'), s => top(s) / hat, s => s.topLevel);
  return out.sort((a, b) => a.at - b.at);
}

/** The bars and beats around a stroke that are asked whether they have the same drum there. */
const BARS = [-4, -2, -1, 1, 2, 4], BEATS = [-2, -1, 1, 2];
/** How much a pattern that always, or never, has a drum there makes up for: so much of `by`. */
const PATTERN = 0.55;
/** From what share of the places around on a hi-hat is taken to go on under a snare, which hides it. */
const HIDDEN = 0.7;
/** How much a weak one counts in that, beside a clear one. */
const FAINT = 0.8;
/** The least time an open hi-hat has to itself, in seconds. */
const RING_SECS = 0.16;
/** Drums as near as this are struck together, in seconds. */
const SAME = 0.04;

/** The drums that are left when the pattern of the bars has had its say: a weak one that comes back every bar counts, and one that nothing comes near is left out. at: the beats; perBar: how many make a bar. */
export function drumsOn(hits: readonly DrumHit[], at: readonly number[], perBar: number): DrumHit[] {
  const kind = (h: DrumHit) => (h.drum === 'open' ? 'closed' : h.drum), hat = (h: DrumHit) => kind(h) === 'closed';
  const near = (row: readonly number[], t: number, by: number) => { let a = 0, b = row.length; while (a < b) { const m = (a + b) >> 1; if (row[m] < t - by) a = m + 1; else b = m; } return row[a] <= t + by; };
  // The noise of a snare reaches the top as well, so whether a hi-hat is under it is told by the places around only
  const snares = hits.filter(h => h.drum === 'snare' && h.by >= 1).map(h => h.at), hidden = (h: DrumHit) => hat(h) && near(snares, h.at, SAME);
  const rows = new Map<string, number[]>(), faint = new Map<string, number[]>();
  for (const h of hits) if (!hidden(h)) { const into = h.by >= 1 ? rows : faint; into.set(kind(h), [...(into.get(kind(h)) ?? []), h.at]); }
  /** What share of the places some beats away has the drum. */
  const share = (drum: string, t: number, steps: readonly number[]) => {
    const row = rows.get(drum) ?? [], weak = faint.get(drum) ?? [], top = drum === 'closed';
    let i = at.findIndex(b => b > t) - 1;
    if (i < 0) i = t < at[0] ? 0 : at.length - 2;
    const gap = at[i + 1] - at[i], part = (t - at[i]) / gap;
    let n = 0, has = 0;
    for (const s of steps) { const a = at[i + s], b = at[i + s + 1]; if (a === undefined || b === undefined) continue; const w = a + part * (b - a); if (top && near(snares, w, SAME)) continue; n++; has += near(row, w, gap / 9) ? 1 : top && near(weak, w, gap / 9) ? FAINT : 0; }
    return n ? has / n : 0.5;
  };
  const bars = BARS.map(b => b * perBar), speaks = (drum: string, t: number) => Math.max(share(drum, t, bars), drum === 'closed' ? share(drum, t, BEATS) : 0);
  const kept = hits.filter(h => (hidden(h) ? speaks('closed', h.at) >= HIDDEN : h.by + 2 * PATTERN * (speaks(kind(h), h.at) - 0.5) >= 1));
  const tops = kept.filter(hat).map(h => h.at), usual = levelOf(kept.filter(h => hat(h) && !hidden(h)).map(h => h.vel), 0.5);
  const under = kept.filter(h => h.drum === 'snare' && !near(tops, h.at, SAME) && speaks('closed', h.at) >= HIDDEN).map(h => ({ at: h.at, by: 0.5 }));
  // How hard, and whether open, cannot be heard under the snare
  // One that the next follows at once cannot be left to ring, and what is taken for its ringing is that one
  const rung = (h: DrumHit): DrumHit => { if (h.drum !== 'open') return h; const next = tops.find(t => t > h.at + SAME); return next !== undefined && next - h.at < RING_SECS ? { ...h, drum: 'closed' } : h; };
  return [...kept.filter(h => !hidden(h)).map(rung), ...[...kept.filter(hidden), ...under].map((h): DrumHit => ({ at: h.at, drum: 'closed', vel: usual, by: h.by }))].sort((a, b) => a.at - b.at);
}
