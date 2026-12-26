// Makes a recording longer or shorter without changing its pitch, along a map from its time to the song's, which may bend where the tempo
// changes. The sound is copied as it is for as long as possible. When it has run too far ahead of its place or behind it, it goes on from
// another place nearby where the waves look the same, so that a period or a few are repeated or left out. Attacks are never repeated
// nor left out, and lie exactly where the map puts them (core/onsets.ts). Every channel is cut at the same places, which keeps the stereo picture.
// Pure rules: whole recordings at a time, not for the audio thread. See docs/audio-editing-plan.md, decision 5.
import { findOnsets } from './onsets';

/** Where moments of a recording go: pairs of its time and the new time, in seconds, both rising. Between them time goes evenly, and after the last as before it. */
export type TimeMap = readonly (readonly [from: number, to: number])[];

/** Lets a recording follow a map (Strategy): the new channels, `length` seconds long. */
export type Stretcher = (channels: readonly Float32Array[], rate: number, map: TimeMap, length: number) => Float32Array[];

/** How far the sound may be from its place before it moves, in seconds. */
const ASTRAY = 0.016;
/** How far around the best place one with like waves is looked for, in seconds: a whole period of the lowest notes of a bass fits in it. */
const SEARCH = 0.014;
/** How long the sound takes to go over to the other place, and to an attack, in seconds. */
const OVER = 0.012, INTO_ATTACK = 0.005;
/** How long after an attack nothing is moved, and how much before it still belongs to it, in seconds. */
const HOLD = 0.045, BEFORE = 0.002;
/** Moments tried for one move, and how far apart, in seconds. */
const TRIES = 4, TRY_STEP = 0.008;
/** The waves are compared at about this rate at first. */
const COARSE = 8000;

/** A move: from output frame `at` on, over `over` frames, the sound goes over to reading `shift` frames ahead of the output. alike: how alike the two are, 0–1. */
interface Move { at: number; over: number; shift: number; alike: number }

/** The other side of a map: x at one side to the other side. */
export function along(map: TimeMap, x: number, from: 0 | 1): number {
  const to = from ? 0 : 1;
  if (map.length < 2) return x + (map.length ? map[0][to] - map[0][from] : 0);
  // The first place at or after x, by halves, as a recording stretched between its hits has hundreds
  let i = 1;
  for (let last = map.length - 1; i < last;) { const mid = (i + last) >> 1; if (x > map[mid][from]) i = mid + 1; else last = mid; }
  const a = map[i - 1], b = map[i], k = (b[to] - a[to]) / (b[from] - a[from]);
  return a[to] + (x - a[from]) * k;
}

/** How alike two stretches of a sound are, −1 to 1; 1 if both are silent. */
function likeness(x: Float32Array, a: number, b: number, n: number): number {
  let ab = 0, aa = 0, bb = 0;
  const from = Math.max(0, -a, -b), to = Math.min(n, x.length - a, x.length - b);
  for (let i = from; i < to; i++) { const p = x[a + i], q = x[b + i]; ab += p * q; aa += p * p; bb += q * q; }
  const quiet = 1e-9 * n;
  if (aa < quiet && bb < quiet) return 1;
  return ab / Math.sqrt((aa + quiet) * (bb + quiet));
}

/** Plans the moves for one recording. */
class MovePlanner {
  private readonly coarse: Float32Array;
  private readonly by: number;
  private readonly moves: Move[] = [];

  constructor(private readonly mono: Float32Array, private readonly rate: number, private readonly map: TimeMap, private readonly length: number) {
    this.by = Math.max(1, Math.round(rate / COARSE));
    this.coarse = new Float32Array(Math.floor(mono.length / this.by));
    for (let i = 0; i < this.coarse.length; i++) { let v = 0; for (let k = 0; k < this.by; k++) v += mono[i * this.by + k]; this.coarse[i] = v / this.by; }
  }

  private frames(secs: number) { return Math.round(secs * this.rate); }
  /** The frame of the recording that belongs at an output frame. */
  private wanted(at: number) { return along(this.map, at / this.rate, 1) * this.rate; }

  /** The moves, and how far ahead the recording is read at the very start. */
  plan(): { start: number; moves: Move[] } {
    const start = Math.round(this.wanted(0)), before = this.frames(BEFORE), into = this.frames(INTO_ATTACK);
    // Stretches from one attack to the next: each starts right in its place
    const attacks = findOnsets(this.mono, this.rate).map(from => ({ from, to: Math.round(along(this.map, from / this.rate, 0) * this.rate) }))
      .filter(a => a.to > before + into && a.to < this.length);
    let shift = start, from = Math.min(0, start), at = 0;
    for (const a of attacks) {
      shift = this.fill(at, a.to - before - into, shift, from, a.from - before);
      const next = a.from - a.to;
      if (next !== shift) this.moves.push({ at: a.to - before - into, over: into, shift: next, alike: 0 });
      shift = next; at = a.to; from = a.from;
    }
    this.fill(at, this.length, shift, from, Infinity);
    return { start, moves: this.moves };
  }

  /**
   * Fills the output from frame `at` to `end` with sound after the attack at `first` of the recording and before `last`, where the next begins.
   * Returns how far ahead it reads at the end.
   */
  private fill(at: number, end: number, shift: number, first: number, last: number): number {
    const astray = this.frames(ASTRAY), over = this.frames(OVER), step = this.frames(0.001), into = this.frames(INTO_ATTACK);
    // After a short sound, the little there is between two attacks
    let o = at + Math.min(this.frames(HOLD), Math.max(0, Math.floor((Math.min(end - at, last - first)) / 2)));
    for (; o + over < end; o += step) {
      const off = o + shift - this.wanted(o);
      // Going on like this would run into the next attack too soon: move while there is still room for it
      const runsOut = end + shift + into > last && (o + shift + over + step > last || o + 2 * over >= end);
      if (Math.abs(off) <= astray && !runsOut) continue;
      const m = this.bestMove(o, end, shift, off > 0 || runsOut, first, last);
      if (!m) continue;
      this.moves.push(m);
      shift = m.shift;
      o = m.at + over;
    }
    return shift;
  }

  /** The best move at or soon after an output frame, back or ahead, or undefined if there is no room for one. */
  private bestMove(o: number, end: number, shift: number, back: boolean, first: number, last: number): Move | undefined {
    const over = this.frames(OVER), search = this.frames(SEARCH), astray = this.frames(ASTRAY);
    let best: Move | undefined;
    for (let k = 0; k < TRIES; k++) {
      const at = o + k * this.frames(TRY_STEP);
      if (at + over >= end || (k && at + shift + over > last)) break;
      // To the other side of its place, so that it can go on for long
      const aim = Math.round(this.wanted(at) + (back ? -astray : astray) * 0.8);
      const low = Math.max(Math.min(aim, last - 3 * over) - search, back ? first + this.frames(HOLD) / 2 : at + shift + over / 4);
      // Near the end, only a place from which the sound does not reach the next attack
      const room = end - at < 3 * over ? last - this.frames(INTO_ATTACK) - (end - at) : last - 2 * over;
      const high = Math.min(aim + search, room, back ? at + shift - over / 4 : Infinity);
      const found = this.search(at + shift, Math.round(low), Math.round(high), over);
      if (found && (!best || found.alike > best.alike + 0.02)) best = { at, over, shift: found.place - at, alike: Math.max(0, found.alike) };
    }
    if (best || !back) return best;
    // Hardly anything lies between two attacks: go round what there is
    const place = Math.round(Math.max(first, Math.min(o + shift - over, last - 2 * over)));
    return o + over < end && place < o + shift ? { at: o, over, shift: place - o, alike: 0 } : undefined;
  }

  /** The place from `low` to `high` whose sound is most like that at `here`: roughly first, then to the frame. */
  private search(here: number, low: number, high: number, n: number): { place: number; alike: number } | undefined {
    if (high < low) return undefined;
    const { by, coarse, mono } = this, h = Math.round(here / by), m = Math.ceil(n / by);
    let place = low, alike = -2;
    for (let p = Math.round(low / by); p <= Math.round(high / by); p++) { const c = likeness(coarse, h, p, m); if (c > alike) { alike = c; place = p * by; } }
    const around = Math.max(low, Math.min(high, place));
    alike = -2;
    for (let p = Math.max(low, around - by); p <= Math.min(high, around + by); p++) { const c = likeness(mono, here, p, n); if (c > alike) { alike = c; place = p; } }
    return { place, alike };
  }
}

/** Copies a channel with its moves made. */
function render(x: Float32Array, length: number, start: number, moves: readonly Move[]): Float32Array {
  const out = new Float32Array(length);
  const copy = (from: number, to: number, shift: number) => {
    const a = Math.max(from, -shift, 0), b = Math.min(to, x.length - shift, length);
    if (b > a) out.set(x.subarray(a + shift, b + shift), a);
  };
  let at = 0, shift = start;
  for (const m of moves) {
    copy(at, m.at, shift);
    for (let i = 0; i < m.over && m.at + i < length; i++) {
      const o = m.at + i, b = (i + 0.5) / m.over, a = 1 - b;
      // As loud on the way as before and after, however alike the two are
      const level = 1 / Math.sqrt(a * a + b * b + 2 * a * b * m.alike);
      out[o] = ((x[o + shift] ?? 0) * a + (x[o + m.shift] ?? 0) * b) * level;
    }
    at = m.at + m.over;
    shift = m.shift;
  }
  copy(at, length, shift);
  return out;
}

/** The stretcher (see the top of the file). A map that changes nothing gives back the same sound. */
export const stretch: Stretcher = (channels, rate, map, length) => {
  const n = channels[0]?.length ?? 0, frames = Math.max(0, Math.round(length * rate));
  if (!n) return channels.map(() => new Float32Array(frames));
  let mono = channels[0];
  if (channels.length > 1) {
    mono = new Float32Array(n);
    for (const c of channels) for (let i = 0; i < n; i++) mono[i] += c[i] / channels.length;
  }
  const { start, moves } = new MovePlanner(mono, rate, map, frames).plan();
  return channels.map(c => render(c, frames, start, moves));
};

/** The map that plays a recording at a share of its speed: 0.8 makes it a quarter longer. */
export const evenMap = (secs: number, speed: number): TimeMap => [[0, 0], [secs, secs / speed]];
