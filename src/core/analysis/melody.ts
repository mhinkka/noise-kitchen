// The melody of a recording: the notes one voice hums, sings, whistles or plays, one after another. The pitch is followed through the sound and then cut
// into notes. Both are done by finding the likeliest course through the whole (Viterbi's way), as a look by itself is easily fooled by noise, by an
// octave, or by a slide, and what stands before and after it tells better. Chords and full mixes have no such course. See decision 99.
import { alikeness, hillsOf, roundAt } from './pitch';
import { noteOf } from './scale';

/** A note heard. at, secs: its start and length in seconds; sung: the pitch it was held at, with decimals, before any tuning is left out; vel: how loud, 0 to 1, beside the loudest; sure: whether the pitch was clear. */
export interface MelodyNote { at: number; secs: number; pitch: number; sung: number; vel: number; sure: boolean }
/**
 * What was found. tuning: how far from the notes of the keyboard it is sung as a whole, in semitones, which the pitches leave out, or null if its notes
 * keep to no tuning; slides: how much of the time the voice slides rather than holds a note, 0 to 1; heard: how many seconds were listened to.
 */
export interface Melody { notes: MelodyNote[]; tuning: number | null; slides: number; heard: number }

/** The most of a sound that is listened to, in seconds. */
export const MOST_HEARD = 180;
/** The rate the sound is brought near to, as a melody has nothing to tell above, and the edges of what is listened to, in Hz: below lie rumble and hum. */
const RATE = 11_000, LOW_EDGE = 75, HIGH_EDGE = 3200;
/** The lowest and highest note followed, in Hz: from a low voice to a whistle. */
const LOWEST = 70, HIGHEST = 2200;
/** How often a look is taken, and how much of the sound it compares, in seconds. */
const HOP = 0.01, LOOK = 0.06;
/** How many pitches of a look are weighed. */
const CHOICES = 6;
/** How clear a pitch must be to count, 1 being a wave that repeats exactly. Noise alone seldom gets there. */
const CLEAR = 0.42;
/** What an octave lower costs, as a wave is as alike after two rounds as after one; a change of a semitone from look to look; and starting or ending a sound. */
const LOWER = 0.09, MOVE = 0.035, TURN = 0.35;
/** What a look off its note costs at most, in semitones, and what going to another note costs: a note must be worth it to be one, so vibrato and slides are none. */
const OFF = 1.2, CHANGE = 2.4;
/** The shortest note, and the longest that counts as a slide where it lies between the notes before and after it, in seconds. */
const SHORTEST = 0.06, SLIDE = 0.1;
/** The pitch slides where it moves faster than this, in semitones a second, over so many looks each way: vibrato stays below. */
const SLIDING = 25, AROUND = 2;
/** What a look counts for its note on a slide, beside one where the pitch is held: a slide has a pitch at every moment, but is no note. */
const PASSING = 0.15;
/** The shortest time that a note is held for, in seconds: what only slides past is none. */
const HELD = 0.03;
/** How much the notes of a voice must agree on their tuning for it to have one: 1 is all of them exactly, and notes at random come near 0. */
const IN_TUNE = 0.5;
/** A note is struck again where it gets this much quieter and then as loud as before, as gains. */
const DIP = 0.55;
/** How clear a note must be on average to be sure. */
const SURE = 0.6;
/** An unclear note this far above or below all that is clear is breath, in semitones: a k, a t or an h rings in the mouth near 1500 Hz, almost as a note. */
const BREATH = 12;
/** A melody has at least so many notes, on two pitches or more, sounds for so much of the time between its first and last, and is so clear in the middle. */
const FEWEST = 3, SHARE = 0.25, MIDDLE = 0.5;

/** A sound without what lies below or above an edge: two filters of the second order in a row. */
function past(x: Float32Array, rate: number, hz: number, high: boolean): Float32Array {
  const w = (2 * Math.PI * Math.min(hz, rate * 0.45)) / rate, a = Math.sin(w) / Math.SQRT2, c = Math.cos(w), norm = 1 + a;
  const b1 = (high ? -(1 + c) : 1 - c) / norm, b0 = Math.abs(b1) / 2, a1 = (-2 * c) / norm, a2 = (1 - a) / norm;
  let y = x;
  for (let k = 0; k < 2; k++) {
    const out = new Float32Array(y.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < y.length; i++) {
      const v = b0 * y[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = y[i]; y2 = y1; y1 = v;
      out[i] = v;
    }
    y = out;
  }
  return y;
}

/** The sound as it is listened to: without rumble and hiss, and at a lower rate. */
function readied(x: Float32Array, rate: number): { y: Float32Array; rate: number } {
  const every = Math.max(1, Math.floor(rate / RATE)), y = past(past(x, rate, HIGH_EDGE, false), rate, LOW_EDGE, true);
  return { y: every > 1 ? Float32Array.from({ length: Math.floor(y.length / every) }, (_, i) => y[i * every]) : y, rate: rate / every };
}

/** The best way through some steps, each with choices of its own. costs: what a choice costs by itself; between: what going from one of the step before costs. */
function bestWay(steps: readonly (readonly number[])[], between: (step: number, from: number, to: number) => number): number[] {
  let so: number[] = [];
  const came: number[][] = [];
  steps.forEach((costs, i) => {
    const from: number[] = [];
    so = costs.map((cost, to) => {
      if (!i) return cost;
      let best = Infinity, at = 0;
      for (let k = 0; k < so.length; k++) { const v = so[k] + between(i, k, to); if (v < best) { best = v; at = k; } }
      from[to] = at;
      return best + cost;
    });
    came.push(from);
  });
  const way = [so.indexOf(Math.min(...so))];
  for (let i = steps.length - 1; i > 0; i--) way.push(came[i][way[way.length - 1]]);
  return way.reverse();
}

/** What is known of each look: its pitch as MIDI counts, or null where nobody sings; how clear it is; and how loud the sound is there. */
interface Course { pitch: (number | null)[]; clear: number[]; level: number[] }

/** Follows the pitch through a sound. */
function courseOf(y: Float32Array, rate: number): Course {
  const hop = HOP * rate, size = Math.round(LOOK * rate), most = Math.min(size >> 1, Math.ceil(rate / LOWEST) + 2), least = Math.max(2, Math.floor(rate / HIGHEST));
  const high = noteOf(HIGHEST), costOf = (c: { note: number; clear: number }) => 1 - c.clear + LOWER * ((high - c.note) / 12);
  const looks: { note: number; clear: number }[][] = [], level: number[] = [];
  for (let at = 0; at + size <= y.length; at = Math.round(looks.length * hop)) {
    const alike = alikeness(y, at, at + size, most);
    const found = alike ? hillsOf(alike).filter(h => h >= least && alike[h] > CLEAR / 2).map(h => { const r = roundAt(alike, h); return { note: noteOf(rate / r.round), clear: r.height }; }) : [];
    // A high note comes again at many rounds, and the clearest of them need not be the first: so the lower ones count for less here too
    looks.push(found.sort((a, b) => costOf(a) - costOf(b)).slice(0, CHOICES));
    let sum = 0;
    const middle = at + (size >> 1), half = Math.round(hop);
    for (let i = middle - half; i < middle + half; i++) sum += y[i] * y[i];
    level.push(Math.sqrt(sum / (2 * half)));
  }
  // The last choice of each look is that nobody sings
  const way = bestWay(looks.map(l => [...l.map(costOf), 1 - CLEAR + LOWER * 2.5]), (i, a, b) => {
    const from = looks[i - 1][a], to = looks[i][b];
    return from && to ? MOVE * Math.min(16, Math.abs(from.note - to.note)) : from || to ? TURN : 0;
  });
  const chosen = looks.map((l, i) => l[way[i]] as { note: number; clear: number } | undefined);
  return { pitch: chosen.map(c => c?.note ?? null), clear: chosen.map(c => c?.clear ?? 0), level };
}

/** Where the pitch slides from one note to another, look by look. */
function slidingIn(pitch: readonly (number | null)[]): boolean[] {
  return pitch.map((p, i) => {
    if (p === null) return false;
    let a = i, b = i;
    while (a > i - AROUND && (pitch[a - 1] ?? null) !== null) a--;
    while (b < i + AROUND && (pitch[b + 1] ?? null) !== null) b++;
    return b > a && Math.abs(pitch[b]! - pitch[a]!) / ((b - a) * HOP) > SLIDING;
  });
}

/** How far some pitches are from the notes of the keyboard as a whole, −0.5 to 0.5: the middle of the circle they lie on; and how much they agree on it, 0 to 1. */
function tuningOf(pitches: readonly number[]): { by: number; agree: number } {
  let s = 0, c = 0;
  for (const p of pitches) { s += Math.sin(2 * Math.PI * p); c += Math.cos(2 * Math.PI * p); }
  return { by: s || c ? Math.atan2(s, c) / (2 * Math.PI) : 0, agree: Math.hypot(s, c) / Math.max(1, pitches.length) };
}

/** A stretch of looks on one note. */
interface Run { pitch: number; from: number; to: number }

/** Cuts a course into notes: each stretch without a break by the best way through the notes there are. */
function runsOf(pitch: readonly (number | null)[], sliding: readonly boolean[], tuning: number): Run[] {
  const out: Run[] = [];
  for (let from = 0; from < pitch.length; from++) {
    if (pitch[from] === null) continue;
    let to = from;
    while (to < pitch.length && pitch[to] !== null) to++;
    const sung = pitch.slice(from, to).map(p => p! - tuning), low = Math.round(Math.min(...sung)), notes = Math.round(Math.max(...sung)) - low + 1;
    const way = bestWay(sung.map((p, i) => Array.from({ length: notes }, (_, n) => (sliding[from + i] ? PASSING : 1) * Math.min(OFF, Math.abs(p - low - n)))), (_, a, b) => (a === b ? 0 : CHANGE));
    way.forEach((n, i) => { const last = out[out.length - 1]; if (i && last.pitch === low + n) last.to++; else out.push({ pitch: low + n, from: from + i, to: from + i + 1 }); });
    from = to;
  }
  return out;
}

/** A note cut where it is struck again: where the sound gets quieter for a moment. */
function struckAgain(r: Run, level: readonly number[]): Run[] {
  const least = Math.round(SHORTEST / HOP), cuts: number[] = [];
  let top = 0, low = Infinity, lowAt = 0;
  for (let i = r.from; i < r.to; i++) {
    const v = level[i];
    if (v < low && top) { low = v; lowAt = i; }
    // Up again after a dip
    if (top && low < top * DIP && v > low / DIP && v > top * DIP && lowAt - (cuts[cuts.length - 1] ?? r.from) >= least && r.to - lowAt >= least) { cuts.push(lowAt); top = v; low = Infinity; continue; }
    if (v >= top) { top = v; low = Infinity; }
  }
  return [r.from, ...cuts].map((from, i) => ({ pitch: r.pitch, from, to: cuts[i] ?? r.to }));
}

/** Without the notes passed on a slide from one to another, held for no time or for a moment only: the note slid to begins earlier instead. */
function withoutSlides(runs: readonly Run[], held: (r: Run) => number): Run[] {
  const out: Run[] = [];
  let slid: number | undefined; // where the slide under way began
  runs.forEach((r, i) => {
    const before = out[out.length - 1], next = runs[i + 1], from = slid ?? r.from;
    const passed = before?.to === from && next?.from === r.to && (r.to - from) * HOP < SLIDE && (r.pitch - before.pitch) * (next.pitch - r.pitch) > 0;
    if (passed || (next?.from === r.to && held(r) < HELD)) slid = from;
    // Sliding away at the end of a sound belongs to the note before
    else if (before?.to === from && held(r) < HELD) { before.to = r.to; slid = undefined; }
    else { out.push({ ...r, from }); slid = undefined; }
  });
  return out;
}

/** Without what is only breath between the notes: what is unclear and far from all clear notes. If most of it is unclear, as in a noisy room, all of it stays. */
function withoutBreath(runs: readonly Run[], clear: readonly number[]): Run[] {
  // What is too short for a note says nothing of where the voice is
  const isClear = (r: Run) => (r.to - r.from) * HOP >= SHORTEST - 1e-9 && mean(clear.slice(r.from, r.to)) >= SURE, long = (list: readonly Run[]) => list.reduce((s, r) => s + r.to - r.from, 0);
  const sung = runs.filter(isClear), pitches = sung.map(r => r.pitch), low = Math.min(...pitches) - BREATH, high = Math.max(...pitches) + BREATH;
  return long(sung) * 2 < long(runs) ? [...runs] : runs.filter(r => (r.pitch >= low && r.pitch <= high) || isClear(r));
}

const middleOf = (list: readonly number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
const mean = (list: readonly number[]) => list.reduce((s, v) => s + v, 0) / list.length;

/** Finds the melody of a sound, one channel of it; null if it has none that can be followed, as drums, noise and most chords. */
export function melodyOf(x: Float32Array, rate: number): Melody | null {
  const heard = Math.min(x.length / rate, MOST_HEARD), { y, rate: slow } = readied(x.subarray(0, Math.round(heard * rate)), rate), { pitch, clear, level } = courseOf(y, slow);
  const sliding = slidingIn(pitch), steady = (from: number, to: number) => pitch.slice(from, to).filter((p, i): p is number => p !== null && !sliding[from + i]);
  const held = (r: Run) => steady(r.from, r.to).length * HOP, cut = (tuned: number) => withoutBreath(withoutSlides(runsOf(pitch, sliding, tuned).flatMap(r => struckAgain(r, level)), held), clear);
  // First by all that is held, then by the notes that gives, each counting once
  const rough = cut(tuningOf(steady(0, pitch.length)).by), agreed = tuningOf(rough.filter(r => held(r) >= HELD).map(r => middleOf(steady(r.from, r.to))));
  const tuning = agreed.agree >= IN_TUNE ? agreed.by : null, runs = cut(tuning ?? 0).filter(r => (r.to - r.from) * HOP >= SHORTEST - 1e-9);
  const loudest = Math.max(...runs.map(r => Math.max(...level.slice(r.from, r.to))));
  const notes = runs.map((r): MelodyNote => ({
    at: r.from * HOP + LOOK / 2, secs: (r.to - r.from) * HOP, pitch: r.pitch, sung: middleOf(steady(r.from, r.to)) || r.pitch + (tuning ?? 0),
    vel: Math.round((0.4 + 0.6 * Math.sqrt(Math.max(...level.slice(r.from, r.to)) / loudest)) * 100) / 100,
    sure: mean(clear.slice(r.from, r.to)) >= SURE && held(r) >= SHORTEST,
  })).filter(n => n.pitch >= 0 && n.pitch <= 127);
  if (notes.length < FEWEST || new Set(notes.map(n => n.pitch)).size < 2) return null;
  const last = notes[notes.length - 1], share = notes.reduce((s, n) => s + n.secs, 0) / (last.at + last.secs - notes[0].at);
  return share < SHARE || middleOf(clear.filter(c => c > 0)) < MIDDLE ? null
    : { notes, tuning, slides: sliding.filter(Boolean).length / pitch.filter(p => p !== null).length, heard };
}
