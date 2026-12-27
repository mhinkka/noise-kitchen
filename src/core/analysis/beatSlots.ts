// The sixteenths of the beat of a recording, what sounds on each, and the likeliest line through them: what reading its bass (bassHeard.ts), its lead
// (leadHeard.ts) and the rhythm of its chords (rhythmHeard.ts) have in common.
import { TONES, type MusicCourse } from './course';

/** Into how many parts a beat is cut. */
export const PARTS = 4;
/** Where a note is looked at for whether it is struck again, in seconds from the edge of a slot. */
const JUST_BEFORE = [-0.02, -0.06], JUST_AFTER = [0.07, 0.11];

/** The value that this share of all are below. */
export const level = (v: ArrayLike<number>, share: number) => { const s = Float64Array.from(v).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * share))] ?? 0; };

/** The edges of the slots, in seconds: sixteenths from the first beat to the end of the last, one more than there are slots. */
export const slotEdges = (at: readonly number[]): number[] =>
  [...at, at[at.length - 1] * 2 - at[at.length - 2]].flatMap((t, i, all) => (i + 1 < all.length ? Array.from({ length: PARTS }, (_, p) => t + ((all[i + 1] - t) * p) / PARTS) : [t]));

/** The strength of each note in each slot. */
export function slotTones(m: MusicCourse, edges: readonly number[]): Float64Array[] {
  const frames = m.tones.length / TONES;
  return edges.slice(0, -1).map((edge, s) => {
    const a = Math.min(frames - 1, Math.max(0, Math.round(edge / m.toneHop))), b = Math.min(frames, Math.max(a + 1, Math.round(edges[s + 1] / m.toneHop) + 1)), tone = new Float64Array(TONES);
    for (let f = a; f < b; f++) for (let n = 0; n < TONES; n++) tone[n] += m.tones[f * TONES + n] / (b - a);
    return tone;
  });
}

/** What a way through the slots costs. change, within: to go to another note, on a beat and within one; rest: what silence is worth. */
export interface WayCosts { change: number; within: number; rest: number }

/** The best way through all slots (Viterbi's): for each the index of its note, or the number of notes for none. fits: how well each note fits each slot, of which 1 is usual. */
export function bestWay(fits: readonly (ArrayLike<number>)[], notes: number, { change, within, rest }: WayCosts): Int16Array {
  const way: Int16Array[] = [], path = new Int16Array(fits.length);
  let best = new Float64Array(notes + 1);
  fits.forEach((fit, s) => {
    const cost = s % PARTS ? within : change, from = new Int16Array(notes + 1), next = new Float64Array(notes + 1);
    let top = 0;
    for (let i = 1; i <= notes; i++) if (best[i] > best[top]) top = i;
    for (let i = 0; i <= notes; i++) {
      const stay = best[i] >= best[top] - cost;
      from[i] = stay ? i : top;
      next[i] = (stay ? best[i] : best[top] - cost) + (i === notes ? rest : Math.min(1.5, fit[i]));
    }
    best = next;
    way.push(from);
  });
  for (let s = fits.length - 1, i = best.indexOf(Math.max(...best)); s >= 0; s--) { path[s] = i; i = way[s][i]; }
  return path;
}

/** How strong a note with its harmonics is at a time. n: the note, counted from the lowest there is. */
export function strengthAt(m: MusicCourse, n: number, t: number): number {
  const f = Math.min(m.tones.length / TONES - 1, Math.max(0, Math.round(t / m.toneHop)));
  return [0, 12, 19, 24].reduce((v, up) => v + (n + up < TONES ? m.tones[f * TONES + n + up] : 0), 0);
}

/** How many times as strong some notes become at the edge of a slot. */
export function swellsAt(m: MusicCourse, notes: readonly number[], edge: number): number {
  const by = (t: number) => notes.reduce((v, n) => v + strengthAt(m, n, t), 0);
  return Math.max(...JUST_AFTER.map(d => by(edge + d))) / (Math.min(...JUST_BEFORE.map(d => by(edge + d))) + 1e-6);
}
