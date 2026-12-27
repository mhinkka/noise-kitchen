// Where the chords of a recording sound at all, and the rhythm in which they are struck: where in the bar the notes of the chord grow louder, over all bars
// together. What is played in between, and what single bars do otherwise, is not told. See decision 161.
import { level, PARTS, slotEdges, slotTones, swellsAt } from './beatSlots';
import type { BeatFound } from './beats';
import type { ChordHeard } from './chordsHeard';
import type { WayHeard } from './musicHeard';
import { chordAt, CHORDS, type ChordChange } from '../chords';
import { LOW_TONE, type MusicCourse } from './course';

/** Between which notes chords are looked for: over the bass, and below most of the leads. */
const FROM = 52, TO = 80;
/** What share of the strongest place of a bar one must have to count as struck; and what share the middle one may have at most, or the places do not differ enough to tell. */
const STRUCK = 0.5, FLAT = 0.45;
/** What a rise counts for at the most, so that a chord after silence does not outweigh all others. */
const MOST = 4;

/** What share of their usual strength the notes of a chord have at least in a bar: below it, what sounds are drums, or nothing. */
const HEARD = 0.18;

/** The notes of a chord, counted from the lowest there is, between those looked at. */
const notesOf = ({ kind, root }: ChordChange) => { const of = CHORDS[kind].notes.map(n => (n + root) % 12); return Array.from({ length: TO - FROM + 1 }, (_, i) => FROM + i).filter(n => of.includes(n % 12)).map(n => n - LOW_TONE); };

/** The chords without those of bars in which nothing but drums sounds, where there is none. */
export function chordsSounding(m: MusicCourse, { at, perBar, first }: Pick<BeatFound, 'at' | 'perBar' | 'first'>, chords: readonly ChordHeard[]): ChordHeard[] {
  if (at.length < perBar * 2) return [...chords];
  const strength = slotTones(m, slotEdges(at)).map((t, s) => { const c = chordAt(chords, s / PARTS); return c && c.kind !== 'none' ? Math.sqrt(notesOf(c).reduce((v, n) => v + t[n] ** 2, 0)) : 0; }), usual = level(strength, 0.6);
  const out: ChordHeard[] = [], add = (c: ChordHeard) => { if (c.kind !== 'none' || out[out.length - 1]?.kind !== 'none') out.push(c); };
  for (let bar = (first % perBar) - (first % perBar ? perBar : 0); bar < at.length; bar += perBar) {
    const from = Math.max(0, bar), to = Math.min(at.length, bar + perBar), here = chordAt(chords, from) as ChordHeard | undefined;
    if (level(strength.slice(from * PARTS, to * PARTS), 0.5) < usual * HEARD) { add({ root: 0, kind: 'none', at: at[from], beat: from, sure: 1 }); continue; }
    if (here && (here.beat === from || out[out.length - 1]?.kind === 'none')) add({ ...here, at: at[from], beat: from });
    for (const c of chords) if (c.beat > from && c.beat < to) add(c);
  }
  return out;
}

/** Where in a bar the chords are struck, in beats from its start; empty where that cannot be told, so that they are better held. */
export function chordRhythm(m: MusicCourse, { beat: { at, perBar, first }, harmony }: WayHeard): number[] {
  if (at.length < perBar * 2) return [];
  const long = perBar * PARTS, rise = new Float64Array(long), count = new Float64Array(long), edges = slotEdges(at);
  for (let s = 0; s + 1 < edges.length; s++) {
    const chord = chordAt(harmony.chords, s / PARTS);
    if (!chord || chord.kind === 'none') continue;
    const k = (((s - first * PARTS) % long) + long) % long;
    rise[k] += Math.min(MOST, Math.max(0, Math.log2(swellsAt(m, notesOf(chord), edges[s]))));
    count[k]++;
  }
  const by = rise.map((v, k) => (count[k] ? v / count[k] : 0)), top = Math.max(...by);
  if (!(top > 0) || level(by, 0.5) > top * FLAT) return [];
  // Of neighbours only the stronger: a rise is seen a little before and after it too
  return [...by].flatMap((v, k) => (v >= top * STRUCK && v >= by[(k + 1) % long] && v > by[(k + long - 1) % long] ? [k / PARTS] : []));
}
