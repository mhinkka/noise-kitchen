// The lead of a recording of music, read on its beat as its bass is (bassHeard.ts), and only in the bars where one voice stands out clearly: elsewhere the
// notes would mostly be guessed. In most music no voice does, and then there is none. See decision 161.
import { bestWay, level, PARTS, slotEdges, slotTones, swellsAt } from './beatSlots';
import type { BeatFound } from './beats';
import { LOW_TONE, type MusicCourse } from './course';

/** A note of the lead. at, secs: when and how long, in seconds; vel: how hard, 0 to 1. */
export interface LeadNote { at: number; secs: number; pitch: number; vel: number }

/** The notes a lead plays, as MIDI notes: over the bass and the left hand. */
const LOWEST = 57, HIGHEST = 88, NOTES = HIGHEST - LOWEST + 1;
/** The harmonics of a note, how much each counts, and how much what sounds an octave or a twelfth below speaks against it. */
const HARMONICS = [[0, 1], [12, 0.45], [19, 0.3], [24, 0.2]] as const, BELOW = [[-12, 0.45], [-19, 0.3]] as const;
/** How much more a note counts for each octave it is higher, as leads lie on top. */
const HIGHER = 0.15;
/** What it costs to change the note, on a beat and within one, and what silence is worth, beside the usual strength of the lead. */
const COSTS = { change: 0.2, within: 0.3, rest: 0.35 };
/** What share of all that sounds over the bass must be of the note, over a bar, for a voice that stands out; and in what share of the bars, but at least how many, there must be one for a lead to be written. */
const OWN = 0.6, BARS = 0.5, FEWEST = 6;
/** How many times as strong a note must become to be struck again. */
const SWELLS = 1.6;

/** Finds it; empty where no voice stands out. */
export function leadOf(m: MusicCourse, { at, perBar, first }: Pick<BeatFound, 'at' | 'perBar' | 'first'>): LeadNote[] {
  if (at.length < perBar * 2) return [];
  const edges = slotEdges(at), tones = slotTones(m, edges);
  const fits = tones.map(t => Float64Array.from({ length: NOTES }, (_, i) => {
    const n = LOWEST + i - LOW_TONE, of = (all: readonly (readonly [number, number])[]) => all.reduce((v, [by, much]) => v + Math.sqrt(t[n + by] ?? 0) * much, 0);
    return (of(HARMONICS) - of(BELOW)) * (1 + (HIGHER * i) / 12);
  }));
  const strongest = fits.map(f => Math.max(...f)), usual = level(strongest, 0.7);
  if (!(usual > 0)) return [];
  const path = bestWay(fits.map(f => f.map(v => v / usual)), NOTES, COSTS), power = (v: ArrayLike<number>) => Array.from(v).reduce((a, x) => a + x * x, 0);
  // Bar by bar, how much of the sound is the voice found
  const long = perBar * PARTS, ahead = (first % perBar) * PARTS - (first % perBar ? long : 0), clear = new Set<number>();
  let bars = 0;
  for (let from = ahead; from < path.length; from += long) {
    let own = 0, all = 0, sounding = 0;
    for (let s = Math.max(0, from); s < Math.min(path.length, from + long); s++) {
      if (path[s] === NOTES) continue;
      sounding++;
      all += power(tones[s].subarray(LOWEST - LOW_TONE));
      own += HARMONICS.reduce((v, [up]) => v + (tones[s][LOWEST + path[s] - LOW_TONE + up] ?? 0) ** 2, 0);
    }
    if (!sounding) continue;
    bars++;
    if (own >= all * OWN) for (let s = Math.max(0, from); s < from + long; s++) clear.add(s);
  }
  if (clear.size < Math.max(FEWEST, bars * BARS) * long * 0.9) return [];
  const out: LeadNote[] = [];
  path.forEach((i, s) => {
    if (i === NOTES || !clear.has(s)) return;
    const last = out[out.length - 1], on = s > 0 && path[s - 1] === i && clear.has(s - 1);
    if (on && last && swellsAt(m, [LOWEST + i - LOW_TONE], edges[s]) < SWELLS) { last.secs = edges[s + 1] - last.at; return; }
    out.push({ at: edges[s], secs: edges[s + 1] - edges[s], pitch: LOWEST + i, vel: Math.round(100 * Math.min(1, Math.max(0.3, 0.8 * Math.sqrt(Math.max(0, fits[s][i]) / usual)))) / 100 });
  });
  return out;
}
