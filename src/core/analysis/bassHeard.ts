// The bass line in a recording of music, read on its beat: for each sixteenth the low note whose harmonics stand out most, with as few leaps as fit, and
// from those the notes, a new one where the note changes or the bass is struck again. See decision 160.
import type { BeatFound } from './beats';
import { LOW_TONE, TONES, type MusicCourse } from './course';

/** A note of the bass. at, secs: when and how long, in seconds; vel: how hard, 0 to 1. */
export interface BassNote { at: number; secs: number; pitch: number; vel: number }

/** The notes a bass plays, as MIDI notes. */
const LOWEST = 28, HIGHEST = 60, NOTES = HIGHEST - LOWEST + 1;
/** Into how many parts a beat is cut. */
export const PARTS = 4;
/** The harmonics of a note: how many semitones above it, and how much each counts. */
const HARMONICS = [[0, 1], [12, 0.4], [19, 0.55], [24, 0.4], [28, 0.25], [31, 0.2]] as const;
/** How much what sounds an octave or a twelfth below speaks against a note, which is then a harmonic of that, and what sounds a fifth below, which is then the bass under a guitar's fifth. */
const BELOW = [[-12, 0.5], [-19, 0.35], [-7, 0.5]] as const;
/** How many slots before and after count for how strong the bass usually is, so that it is found in a quiet passage too, and what share of the whole recording's strength that is at least. */
const NEAR = 64, QUIETEST = 0.25;
/** How far strong tones stand out from weak ones: below 1, less than they do in the sound. */
const CONTRAST = 0.5;
/** From where on a note is less likely the bass, and how much for each octave. */
const FULL = 45, HIGHER = 0.35;
/** What it costs to change the note, on a beat and within one, and what silence is worth, beside the usual strength of the bass. */
const CHANGE = 0.18, WITHIN = 0.3, REST = 0.3;
/** What share of the low tones must be of the notes found, in the middle one of them: where there is no bass, something above it is taken for one. */
const OWN = 0.15, LOWS_TO = 64;
/** For the same note to be struck again: how much must start in the lows, beside the clearest strokes, and how many times as strong the note itself must become, so that a kick drum over a held note is none. */
const AGAIN = 0.4, SWELLS = 1.6;
/** Where a note is looked at for that, in seconds from the edge of a slot. */
const JUST_BEFORE = [-0.02, -0.06], JUST_AFTER = [0.07, 0.11];

/** What share of the usual loudness a note has at most to be a quiet one, how many seconds around one such notes are looked at, and what share the middle one of those has at least: drums ring softer than that before the bass begins. */
const QUIET = 0.25, PASSAGE = 6, RINGING = 0.09;

const level = (v: Float64Array, share: number) => { const s = Float64Array.from(v).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * share))] ?? 0; };

/** The notes without those of passages so quiet that they are the ringing of drums. The passage decides, as single notes of it can be as loud as those of a quiet bass. loudness: of a note. */
function withoutRinging(notes: readonly BassNote[], loudness: (n: BassNote) => number): BassNote[] {
  const all = Float64Array.from(notes, loudness), usual = level(all, 0.6), quiet = notes.map((n, i) => ({ n, by: all[i] / usual })).filter(o => o.by <= QUIET);
  const rings = new Set(quiet.filter(o => level(Float64Array.from(quiet.filter(q => Math.abs(q.n.at - o.n.at) <= PASSAGE), q => q.by), 0.5) < RINGING).map(o => o.n));
  return notes.filter(n => !rings.has(n));
}

/** Finds it. */
export function bassOf(m: MusicCourse, { at }: Pick<BeatFound, 'at'>): BassNote[] {
  if (at.length < 4) return [];
  // The slots: sixteenths from the first beat to the end of the last
  const edges = [...at, at[at.length - 1] * 2 - at[at.length - 2]].flatMap((t, i, all) => (i + 1 < all.length ? Array.from({ length: PARTS }, (_, p) => t + ((all[i + 1] - t) * p) / PARTS) : [t]));
  const slots = edges.length - 1, frames = m.tones.length / TONES;
  const tone = new Float64Array(TONES), fits: Float64Array[] = [], heard: Float64Array[] = [];
  for (let s = 0; s < slots; s++) {
    const a = Math.min(frames - 1, Math.max(0, Math.round(edges[s] / m.toneHop))), b = Math.min(frames, Math.max(a + 1, Math.round(edges[s + 1] / m.toneHop) + 1));
    tone.fill(0);
    for (let f = a; f < b; f++) for (let n = 0; n < TONES; n++) tone[n] += m.tones[f * TONES + n] / (b - a);
    heard.push(tone.slice(0, LOWS_TO - LOW_TONE + 1));
    for (let n = 0; n < TONES; n++) tone[n] **= CONTRAST;
    fits.push(Float64Array.from({ length: NOTES }, (_, i) => {
      const n = LOWEST + i - LOW_TONE;
      let v = 0;
      for (const [up, by] of HARMONICS) v += (tone[n + up] ?? 0) * by;
      for (const [down, by] of BELOW) v -= (tone[n + down] ?? 0) * by;
      return v * (1 - (HIGHER * Math.max(0, LOWEST + i - FULL)) / 12);
    }));
  }
  const usual = level(Float64Array.from(fits, f => Math.max(...f)), 0.7);
  if (!(usual > 0)) return [];
  const strongest = Float64Array.from(fits, f => Math.max(...f)), near = (v: Float64Array, s: number, share: number) => level(v.subarray(Math.max(0, s - NEAR), s + NEAR), share);
  const usualAt = strongest.map((_, s) => Math.max(usual * QUIETEST, Math.min(usual, near(strongest, s, 0.7))));
  // The best way through all slots: a note for each, or none
  const none = NOTES, way: Int16Array[] = [];
  let best = new Float64Array(NOTES + 1);
  for (let s = 0; s < slots; s++) {
    const cost = s % PARTS ? WITHIN : CHANGE, from = new Int16Array(NOTES + 1), next = new Float64Array(NOTES + 1);
    let top = 0;
    for (let i = 1; i <= none; i++) if (best[i] > best[top]) top = i;
    for (let i = 0; i <= none; i++) {
      const stay = best[i] >= best[top] - cost;
      from[i] = stay ? i : top;
      next[i] = (stay ? best[i] : best[top] - cost) + (i === none ? REST : Math.min(1.5, fits[s][i] / usualAt[s]));
    }
    best = next;
    way.push(from);
  }
  const path = new Int16Array(slots);
  for (let s = slots - 1, i = best.indexOf(Math.max(...best)); s >= 0; s--) { path[s] = i; i = way[s][i]; }
  // A single slot of another note in the middle of one is not the bass, but a drum or what is played over it
  for (let s = 1; s + 1 < slots; s++) if (path[s] !== none && path[s - 1] !== none && path[s + 1] === path[s - 1]) path[s] = path[s - 1];
  const own = path.reduce<number[]>((all, i, s) => {
    if (i === none) return all;
    const of = LOWEST + i - LOW_TONE, sum = heard[s].reduce((a, b) => a + b, 0);
    return [...all, sum ? HARMONICS.reduce((v, [up]) => v + (heard[s][of + up] ?? 0), 0) / sum : 0];
  }, []);
  if (level(Float64Array.from(own), 0.5) < OWN) return [];
  // Where it is struck again: more starts in the lows than usual
  const stroke = Float64Array.from({ length: slots }, (_, s) => { let v = 0; for (let f = Math.max(0, Math.round((edges[s] - 0.03) / m.hop)); f <= Math.round((edges[s] + 0.04) / m.hop); f++) v = Math.max(v, m.lows[f] ?? 0); return v; });
  const strengthOf = (n: number, t: number) => { const f = Math.min(frames - 1, Math.max(0, Math.round(t / m.toneHop))); return [0, 12, 19, 24].reduce((v, up) => v + (m.tones[f * TONES + n + up] ?? 0), 0); };
  const swells = (s: number, n: number) => Math.max(...JUST_AFTER.map(d => strengthOf(n, edges[s] + d))) / (Math.min(...JUST_BEFORE.map(d => strengthOf(n, edges[s] + d))) + 1e-6);
  const out: BassNote[] = [];
  for (let s = 0; s < slots; s++) {
    if (path[s] === none) continue;
    const last = out[out.length - 1], on = s > 0 && path[s - 1] === path[s];
    if (on && last && !(stroke[s] >= near(stroke, s, 0.9) * AGAIN && swells(s, LOWEST + path[s] - LOW_TONE) >= SWELLS)) { last.secs = edges[s + 1] - last.at; continue; }
    out.push({ at: edges[s], secs: edges[s + 1] - edges[s], pitch: LOWEST + path[s], vel: Math.round(100 * Math.min(1, Math.max(0.3, 0.8 * Math.sqrt(fits[s][path[s]] / usualAt[s])))) / 100 });
  }
  return withoutRinging(out, n => { let v = 0; for (let t = n.at + m.toneHop / 2; t < n.at + n.secs; t += m.toneHop) v = Math.max(v, strengthOf(n.pitch - LOW_TONE, t)); return v; });
}
