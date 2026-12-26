// The wavetables that come with the app, each made by a few lines of arithmetic: nothing is recorded, or taken from another synth.
import { clamp } from '../params';
import { noPartials, partialsOf, type Partials } from '../wavetableBands';

/** One of them. id: what an instrument names it by, which must never change; about: how it sounds, from the first frame to the last. */
export interface BuiltinTable { id: string; name: string; about: string; frames(): Partials[] }

const TAU = Math.PI * 2;
/** Fine enough that the corners of a wave leave nothing audible behind in its overtones. */
const FINE = 8192;

/** A frame drawn by a function of the way through one round, from 0 to 1. */
const drawn = (f: (x: number) => number): Partials => partialsOf(Float64Array.from({ length: FINE }, (_, i) => f(i / FINE)));
/** A frame made of overtones, all starting together so that frames blend without cancelling each other. */
function added(strength: (n: number) => number): Partials {
  const p = noPartials();
  for (let n = 1; n < p.sin.length; n++) p.sin[n] = strength(n);
  return p;
}
/** Frames along a table: each made for its place, from 0 to 1. */
const along = (count: number, frame: (t: number) => Partials) => Array.from({ length: count }, (_, i) => frame(i / (count - 1)));
const odd = (n: number) => n % 2 === 1;
/** From a to b, in even ratios. */
const between = (a: number, b: number, t: number) => a * (b / a) ** t;

/** The resonances of a voice for A, E, I, O and U: frequency in Hz and strength. */
const VOWELS = [
  [[730, 1], [1090, 0.5], [2440, 0.12]], [[530, 1], [1840, 0.35], [2480, 0.2]], [[290, 1], [2250, 0.25], [3000, 0.18]], [[570, 1], [840, 0.55], [2410, 0.06]], [[320, 1], [870, 0.25], [2240, 0.03]],
];
/** The note those are for, in Hz. */
const SUNG = 130;

function vowel(t: number): Partials {
  const at = t * (VOWELS.length - 1), a = Math.min(VOWELS.length - 2, Math.floor(at)), by = at - a;
  const peaks = VOWELS[a].map(([hz, s], i) => [hz + (VOWELS[a + 1][i][0] - hz) * by, s + (VOWELS[a + 1][i][1] - s) * by]);
  return added(n => (0.02 + peaks.reduce((sum, [hz, s]) => sum + s * Math.exp(-(((n * SUNG - hz) / (60 + hz * 0.09)) ** 2)), 0)) / Math.sqrt(n));
}

/** The pipes of an organ, as overtones, in the order they join in. */
const STOPS = [1, 2, 3, 4, 6, 8, 5, 10, 12, 16];

/** Strengths that drift along the table: each overtone swells and fades at a pace and from a moment of its own, which are the same every time. */
const drift = (t: number) => added(n => {
  const pace = 1 + ((n * 7919) % 5), from = ((n * 104729) % 97) / 97;
  return n > 80 ? 0 : (0.5 - 0.5 * Math.cos(TAU * (pace * t * 0.5 + from))) ** 2 / n ** 0.8;
});

/** All of them, in the order of the menu. */
export const BUILTIN_TABLES: readonly BuiltinTable[] = [
  {
    id: 'classic', name: 'Classic shapes', about: 'Sine, triangle, saw and square, one after the other.', frames: () => [
      added(n => (n === 1 ? 1 : 0)), added(n => (odd(n) ? (n % 4 === 1 ? 1 : -1) / n ** 2 : 0)), added(n => 1 / n), added(n => (odd(n) ? 1 / n : 0)),
    ],
  },
  { id: 'pulse', name: 'Pulse width', about: 'A square wave that narrows to a thin, nasal pulse.', frames: () => along(24, t => drawn(x => (x < 0.5 - 0.47 * t ? 1 : -1))) },
  {
    id: 'opening', name: 'Opening saw', about: 'A saw behind a filter that opens, with a bright edge where it cuts.',
    frames: () => along(24, t => { const cut = between(1.5, 300, t); return added(n => (1 / n) * (1 / (1 + (n / cut) ** 6) + 1.2 * Math.exp(-(((n - cut) / (cut * 0.2 + 0.3)) ** 2)))); }),
  },
  { id: 'sync', name: 'Sync sweep', about: 'A saw locked to another that runs up to five times as fast: the tearing lead sound.', frames: () => along(48, t => { const by = 1 + 4 * t; return drawn(x => 2 * ((x * by) % 1) - 1); }) },
  { id: 'vowels', name: 'Vowels', about: 'A voice that goes through A, E, I, O and U.', frames: () => along(25, vowel) },
  { id: 'organ', name: 'Organ stops', about: 'A single pipe, joined by one more at each step up to a full organ.', frames: () => STOPS.map((_, i) => added(n => (STOPS.slice(0, i + 1).includes(n) ? 1 / (1 + STOPS.indexOf(n) * 0.12) : 0))) },
  {
    id: 'glass', name: 'Glass', about: 'A pure tone with a few high, ringing overtones that climb.',
    frames: () => along(24, t => { const high = 4 + 20 * t; return added(n => (n === 1 ? 1 : 0) + (n > 2 && (n % 3 === 1 || n % 7 === 0) ? 0.7 * Math.exp(-(((n - high) / 3) ** 2)) : 0)); }),
  },
  { id: 'fm', name: 'FM', about: 'A sine that bends itself, from round to bright and brassy.', frames: () => along(32, t => drawn(x => Math.sin(TAU * x + 5 * t * Math.sin(TAU * x)))) },
  { id: 'tines', name: 'Tines', about: 'A sine with a metallic ring far above it, as in an electric piano.', frames: () => along(32, t => drawn(x => Math.sin(TAU * x + 2.2 * t * Math.sin(TAU * 7 * x)))) },
  { id: 'fold', name: 'Folded sine', about: 'A sine driven until it folds over, again and again.', frames: () => along(32, t => drawn(x => Math.sin((Math.PI / 2) * (1 + 6 * t) * Math.sin(TAU * x)))) },
  { id: 'steps', name: 'Steps', about: 'A sine cut into ever fewer steps, down to a square: old computer games.', frames: () => [32, 16, 12, 8, 6, 5, 4, 3, 2, 1].map(n => drawn(x => clamp(Math.round(Math.sin(TAU * (x + 1e-6)) * n + (n === 1 ? 0.5 * Math.sign(Math.sin(TAU * (x + 1e-6))) : 0)) / n, -1, 1))) },
  { id: 'notches', name: 'Notches', about: 'A saw with gaps that sweep through its overtones, like a phaser standing still.', frames: () => along(32, t => added(n => Math.cos(Math.PI * n * t * 0.25) / n)) },
  { id: 'growl', name: 'Growl', about: 'A throaty burst in every round, from a hum to a snarl. Made for basses.', frames: () => along(32, t => drawn(x => (1 - x) ** 1.5 * Math.sin(TAU * (1 + 9 * t) * x))) },
  { id: 'drift', name: 'Drift', about: 'Overtones that come and go like clouds. Made for slow pads.', frames: () => along(32, drift) },
];
