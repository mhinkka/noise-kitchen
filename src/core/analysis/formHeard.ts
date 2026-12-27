// The form of a recording of music: at which bars it changes, by how loud its lows, its middle and its strokes are, and which of its parts are alike, so
// that music that comes back has the same letter. See decision 161.
import type { BeatFound } from './beats';
import { LOW_TONE, TONES, type MusicCourse } from './course';

/** A part: the beat heard where it begins, and which kind it is, 0 for the first. */
export interface PartOfForm { beat: number; like: number }

/** How many bars are compared before and after a place, and the shortest part. */
const AROUND = 4, SHORTEST = 4;
/** How much must change, in decibels on average, for a new part; and up to what difference two parts are alike. */
const CHANGES = 2.2, ALIKE = 2.5;
/** The most that one side of the sound counts, and how far below the usual loudness is as good as silence. */
const MOST = 12, SILENCE = 30;
/** Up to which note the lows go. */
const LOWS_TO = 48;

const mean = (all: readonly number[][]) => all[0].map((_, i) => all.reduce((v, x) => v + x[i], 0) / all.length);
const apart = (a: readonly number[], b: readonly number[]) => a.reduce((v, x, i) => v + Math.min(MOST, Math.abs(x - b[i])), 0) / a.length;

/** Finds it; empty where nothing changes. */
export function formOf(m: MusicCourse, { at, perBar, first }: Pick<BeatFound, 'at' | 'perBar' | 'first'>): PartOfForm[] {
  const starts: number[] = [];
  for (let b = first; b + perBar <= at.length; b += perBar) starts.push(b);
  if (starts.length < SHORTEST * 2) return [];
  const raw = starts.map(b => {
    const from = at[b], to = at[b + perBar] ?? at[at.length - 1] * 2 - at[at.length - 2], power = [0, 0], strokes = [0, 0];
    const f0 = Math.round(from / m.toneHop), f1 = Math.max(f0 + 1, Math.round(to / m.toneHop)), h0 = Math.round(from / m.hop), h1 = Math.max(h0 + 1, Math.round(to / m.hop));
    for (let f = f0; f < f1; f++) for (let n = 0; n < TONES; n++) power[n + LOW_TONE < LOWS_TO ? 0 : 1] += (m.tones[f * TONES + n] ?? 0) ** 2 / (f1 - f0);
    for (let h = h0; h < h1; h++) { strokes[0] += (m.lows[h] ?? 0) / (h1 - h0); strokes[1] += (m.starts[h] ?? 0) / (h1 - h0); }
    return [...power.map(v => 10 * Math.log10(v + 1e-12)), ...strokes.map(v => 20 * Math.log10(v + 1e-6))];
  });
  const usual = raw[0].map((_, i) => [...raw].map(r => r[i]).sort((a, b) => a - b)[raw.length >> 1]), bars = raw.map(r => r.map((v, i) => Math.max(v, usual[i] - SILENCE)));
  // The greatest changes first, each leaving room for a part on both sides
  const change = bars.map((_, k) => (k < SHORTEST || k > bars.length - SHORTEST ? 0 : apart(mean(bars.slice(Math.max(0, k - AROUND), k)), mean(bars.slice(k, k + AROUND)))));
  const cuts = [0];
  for (const { k } of change.map((by, k) => ({ by, k })).filter(c => c.by >= CHANGES).sort((a, b) => b.by - a.by)) if (cuts.every(c => Math.abs(c - k) >= SHORTEST)) cuts.push(k);
  if (cuts.length < 2) return [];
  cuts.sort((a, b) => a - b);
  const kinds: number[][] = [];
  const parts = cuts.map((k, i): PartOfForm => {
    const sound = mean(bars.slice(k, cuts[i + 1] ?? bars.length)), near = kinds.map(x => apart(x, sound)), nearest = near.indexOf(Math.min(...near));
    const like = near.length && near[nearest] <= ALIKE ? nearest : kinds.push(sound) - 1;
    return { beat: starts[k], like };
  });
  // What goes on alike after a short change is the same part still
  const told = parts.filter((p, i) => !i || p.like !== parts[i - 1].like);
  return told.length > 1 ? told : [];
}
