// Looks for the best places of a dozen knobs or so by trying, in two ways that take turns. KnobWalk turns one knob at a time, which gets near quickly.
// KnobSearch then finds what only several knobs together make better: with a cloud of tries around the best place so far, which moves, stretches and
// shrinks with what was good among them. This is the evolution strategy with covariance matrix adaptation (CMA-ES, by N. Hansen), kept short: it needs no slopes, only
// which try was better, and learns which knobs belong together. It knows nothing of sound; see core/soundMatch.ts and decision 162.

import { clamp } from './params';

/** Brings a place outside a knob's travel back into it, as if by a mirror at its end. */
const within = (v: number) => { const w = ((v % 2) + 2) % 2; return w > 1 ? 2 - w : w; };

/** The lower triangle that gives a symmetric matrix when multiplied by itself turned over. */
function rootOf(c: readonly Float64Array[]): Float64Array[] {
  const n = c.length, a = c.map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let v = c[i][j];
    for (let k = 0; k < j; k++) v -= a[i][k] * a[j][k];
    a[i][j] = i === j ? Math.sqrt(Math.max(v, 1e-12)) : v / a[j][j];
  }
  return a;
}

/** What both ways are (Strategy): ask for places to try, tell how far off each of them was, and so on; `best` is the best of all. Places are the knobs' travel, 0 to 1. */
export interface Seeker {
  best: { at: readonly number[]; off: number };
  /** Whether nothing more is to be found this way. */
  readonly settled: boolean;
  ask(): number[][];
  tell(off: readonly number[]): void;
}

/** The first step of a walk, how much longer each good step makes the next one, and how much shorter none on either side. */
const STEP = 0.3, LONGER = 1.6, SHORTER = 0.45;

/** Turns one knob after another, each with a step of its own; after a round, all of them once more the way they went. */
export class KnobWalk implements Seeker {
  best: Seeker['best'];
  private readonly steps: number[];
  /** The knobs left in this round, and where it began. */
  private left: number[] = [];
  private from: readonly number[];
  /** What is being tried: a knob, for the first or second time, or all of them. */
  private now: { knob: number; back: boolean } | 'all' = 'all';

  constructor(start: readonly number[], off: number, private readonly rnd: () => number, step = STEP) {
    this.best = { at: [...start], off };
    this.from = start;
    this.steps = start.map(() => (rnd() < 0.5 ? -step : step));
    this.nextRound();
  }

  get settled() { return this.steps.every(s => Math.abs(s) < 0.01); }

  ask(): number[][] {
    const { at } = this.best, { now } = this;
    return [now === 'all' ? at.map((v, i) => clamp(2 * v - this.from[i], 0, 1)) : at.map((v, i) => (i === now.knob ? this.stepped(i, v) : v))];
  }

  tell([off]: readonly number[]) {
    const better = off < this.best.off, { now } = this;
    if (better) this.best = { at: this.ask()[0], off };
    if (now === 'all') { this.nextRound(); return; }
    const { knob, back } = now;
    if (better) this.steps[knob] = clamp(this.steps[knob] * LONGER, -0.5, 0.5);
    else {
      this.steps[knob] *= back ? -SHORTER : -1;
      if (!back) { this.now = { knob, back: true }; return; }
    }
    this.next();
  }

  /** A step that would leave the knob's travel goes the other way. */
  private stepped(i: number, v: number) { const to = v + this.steps[i]; return to >= 0 && to <= 1 ? to : clamp(v - this.steps[i], 0, 1); }
  private next() {
    const knob = this.left.pop();
    this.now = knob === undefined ? 'all' : { knob, back: false };
    // All of them on once more is of use only where several have moved
    if (this.now === 'all' && this.best.at.filter((v, i) => v !== this.from[i]).length < 2) this.nextRound();
  }
  private nextRound() {
    this.from = this.best.at;
    this.left = this.steps.map((_, i) => i).filter(i => Math.abs(this.steps[i]) >= 0.01);
    for (let i = this.left.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [this.left[i], this.left[j]] = [this.left[j], this.left[i]]; }
    const knob = this.left.pop();
    this.now = knob === undefined ? 'all' : { knob, back: false };
  }
}

/** How many tries a cloud has: few, as each takes a while and there are some hundreds in all. */
const CLOUD = 6;

/** Tries clouds of places. Ask it for places to try, tell it how far off each of them was, and so on; `best` is the best of all. */
export class KnobSearch implements Seeker {
  private middle: number[];
  private root: Float64Array[];
  private readonly shape: Float64Array[];
  private readonly along: Float64Array;
  private readonly steps: Float64Array;
  private tried: Float64Array[] = [];
  private asked: number[][] = [];
  private rounds = 0;
  private readonly weights: number[];
  /** How many tries the weights count for, and the rates at which the step and the shape are learned. */
  private readonly worth: number;
  private readonly rate: { step: number; damp: number; path: number; one: number; many: number };
  /** The best place found and how far off it is. */
  best: Seeker['best'];

  /** start: where to begin, and how far off that is; spread: how far around it the first tries go; rnd: random numbers from 0 to 1. */
  constructor(start: readonly number[], off: number, private spread: number, private readonly rnd: () => number, private readonly together = CLOUD) {
    const n = start.length, few = Math.floor(together / 2), raw = Array.from({ length: few }, (_, i) => Math.log((together + 1) / 2) - Math.log(i + 1)), sum = raw.reduce((a, b) => a + b, 0);
    this.middle = [...start];
    this.best = { at: [...start], off };
    this.weights = raw.map(w => w / sum);
    const worth = this.worth = 1 / this.weights.reduce((s, w) => s + w * w, 0), step = (worth + 2) / (n + worth + 5), one = 2 / ((n + 1.3) ** 2 + worth);
    this.rate = {
      step, damp: 1 + 2 * Math.max(0, Math.sqrt((worth - 1) / (n + 1)) - 1) + step, path: (4 + worth / n) / (n + 4 + (2 * worth) / n),
      one, many: Math.min(1 - one, (2 * (worth - 2 + 1 / worth)) / ((n + 2) ** 2 + worth)),
    };
    this.shape = start.map((_, i) => Float64Array.from(start, (_v, j) => (i === j ? 1 : 0)));
    this.root = rootOf(this.shape);
    this.along = new Float64Array(n);
    this.steps = new Float64Array(n);
  }

  /** Whether its tries have come so close together that nothing more is to be found here. */
  get settled() { return this.spread * Math.sqrt(Math.max(...this.shape.map((r, i) => r[i]))) < 0.004; }

  /** The next places to try. */
  ask(): number[][] {
    const n = this.middle.length;
    this.tried = Array.from({ length: this.together }, () => Float64Array.from({ length: n }, () => this.normal()));
    this.asked = this.tried.map(z => this.middle.map((m, i) => { let y = 0; for (let j = 0; j <= i; j++) y += this.root[i][j] * z[j]; return m + this.spread * y; }));
    return this.asked.map(x => x.map(within));
  }

  /** How far off those places were, in their order. */
  tell(off: readonly number[]) {
    const n = this.middle.length, { step, damp, path, one, many } = this.rate, order = off.map((_, i) => i).sort((a, b) => off[a] - off[b]), good = order.slice(0, this.weights.length);
    if (off[order[0]] < this.best.off) this.best = { at: this.asked[order[0]].map(within), off: off[order[0]] };
    const before = this.middle, moved = good.map(i => this.asked[i].map((x, k) => (x - before[k]) / this.spread)), mean = (of: readonly ArrayLike<number>[], k: number) => this.weights.reduce((s, w, i) => s + w * of[i][k], 0);
    const go = before.map((_, k) => mean(moved, k)), plain = good.map(i => this.tried[i]);
    this.middle = before.map((m, k) => m + this.spread * go[k]);
    this.rounds++;
    let length = 0;
    for (let k = 0; k < n; k++) { this.steps[k] = (1 - step) * this.steps[k] + Math.sqrt(step * (2 - step) * this.worth) * mean(plain, k); length += this.steps[k] ** 2; }
    length = Math.sqrt(length);
    const usual = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n)), steady = length / Math.sqrt(1 - (1 - step) ** (2 * this.rounds)) < (1.4 + 2 / (n + 1)) * usual;
    for (let k = 0; k < n; k++) this.along[k] = (1 - path) * this.along[k] + (steady ? Math.sqrt(path * (2 - path) * this.worth) * go[k] : 0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      this.shape[i][j] = (1 - one - many) * this.shape[i][j] + one * (this.along[i] * this.along[j] + (steady ? 0 : path * (2 - path) * this.shape[i][j]))
        + many * this.weights.reduce((s, w, m) => s + w * moved[m][i] * moved[m][j], 0);
    }
    this.root = rootOf(this.shape);
    this.spread = Math.min(0.5, this.spread * Math.exp((step / damp) * (length / usual - 1)));
  }

  /** A random number around 0, most within 1 of it. */
  private normal() { return Math.sqrt(-2 * Math.log(1 - this.rnd())) * Math.cos(2 * Math.PI * this.rnd()); }
}
