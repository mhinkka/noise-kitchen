// Which parts of its recordings a song needs, so that a file of it can leave out the rest: what the clips play, with a little around it, and what
// they could play as another take. And the song that plays those parts, each a sample of its own, where it played the whole. Recordings that an
// instrument plays too, and those with rounds to choose from, are needed whole. Pure rules; ui/fileSamples.ts cuts the sound. See decision 136.
import { isAudioClip, type AudioTake } from './audioClips';
import { paceOf, type PartPace, type Stretch } from './audioTime';
import { mapClips, allClips } from './slots';
import type { Clip, Song } from './song';
import { beatsIn, secondsBetween, type Tempo } from './songTime';
import { sampleIds } from './subpatch';
import { takesIn, withTakes, type SpareTake } from './takeChoices';
import { followPart } from './takeFollow';
import { linePart } from './takeLines';

/** How much is kept around what a clip plays, for making it a little longer again or fading over, in seconds. */
export const AROUND = 1;
/** How much must be left out for it to be worth it, in seconds; of two parts nearer than that, one is made. */
const WORTH = 2;

/** A part of a sample: how far into it it begins and ends, in seconds, and its id once it is a sample of its own. */
export interface SamplePart extends Stretch { id: string }

/** What a clip plays of one of its takes, in seconds of the sample; null if all of it is needed. */
function playedOf(c: Clip, take: SpareTake, at: number, t: Tempo): Stretch | null {
  // Where the tempo changes, a recording with its own speed that has begun before the clip is another way in at each place the clip is played
  if (take.rounds || (!take.bpm && at < 0 && t.tempos?.length)) return null;
  let from = Infinity, to = 0;
  const size = c.loop ?? c.length, rounds = c.loop && !take.bpm && t.tempos?.length ? Math.ceil(c.length / size - 1e-9) : 1;
  for (let k = 0; k < rounds; k++) {
    const start = c.start + k * size, first = start + at, pace = paceOf(t, take, first);
    from = Math.min(from, secondsBetween(pace, first, Math.max(first, start)));
    to = Math.max(to, secondsBetween(pace, first, start + Math.min(size, c.length)));
  }
  from = Math.min(take.secs, from); to = Math.min(take.secs, to);
  return take.back ? { from: take.secs - to, to: take.secs - from } : { from, to };
}

/**
 * The parts of samples to put into the song's file, by the id of the sample, where that leaves out enough. A sample that is not named is needed
 * whole. Launched clips can be started at any tempo of the song, which playedOf allows for.
 */
export function partsNeeded(s: Song): Map<string, Stretch[]> {
  const whole = new Set(s.tracks.flatMap(t => sampleIds(t.instrument))), found = new Map<string, { secs: number; all: Stretch[] }>();
  for (const c of s.tracks.flatMap(allClips)) {
    if (!isAudioClip(c)) continue;
    for (const take of takesIn(c.audio)) {
      const part = playedOf(c, take, c.audio.at + take.off, s), had = found.get(take.sample) ?? { secs: take.secs, all: [] };
      if (!part) whole.add(take.sample);
      else found.set(take.sample, { secs: Math.max(had.secs, take.secs), all: [...had.all, { from: Math.max(0, part.from - AROUND), to: Math.min(take.secs, part.to + AROUND) }] });
    }
  }
  const out = new Map<string, Stretch[]>();
  for (const [id, { secs, all }] of found) {
    if (whole.has(id)) continue;
    const parts: Stretch[] = [];
    for (const p of all.sort((a, b) => a.from - b.from)) {
      const last = parts[parts.length - 1];
      if (last && p.from - last.to < WORTH) last.to = Math.max(last.to, p.to); else parts.push({ ...p });
    }
    if (secs - parts.reduce((sum, p) => sum + p.to - p.from, 0) >= WORTH) out.set(id, parts);
  }
  return out;
}

/** The paces of a recording from some beats after its first sound on. */
const pacesFrom = (paces: readonly PartPace[], beats: number): PartPace[] =>
  paces.flatMap((p, i) => ((paces[i + 1]?.beat ?? Infinity) <= beats + 1e-9 ? [] : [{ beat: Math.max(0, p.beat - beats), bpm: p.bpm }]));

/** A take that plays a part of its sample where it played the whole, each sound where it was. */
function onPart(take: SpareTake, first: number, t: Tempo, { id, from, to }: SamplePart): SpareTake {
  const cut = take.back ? take.secs - to : from, beats = cut > 0 ? beatsIn(paceOf(t, take, first), first, cut) : 0;
  const { follow: all, ...own } = take, follow = all && followPart(all, from, to);
  return { ...own, ...(follow ? { follow } : {}), sample: id, secs: Math.min(to, take.secs) - from, off: take.off + beats, ...(take.paces ? { paces: pacesFrom(take.paces, beats) } : {}), ...(take.levels ? { levels: linePart(take.levels, from, to) } : {}), ...(take.bends ? { bends: linePart(take.bends, from, to) } : {}) };
}

/** The song playing parts instead of whole samples. made: the parts that became samples, by the id of the whole. */
export function withParts(s: Song, made: ReadonlyMap<string, readonly SamplePart[]>): Song {
  if (!made.size) return s;
  const changed = (c: Clip): Clip => {
    if (!isAudioClip(c) || !takesIn(c.audio).some(t => made.has(t.sample))) return c;
    const takes = takesIn(c.audio).map(take => {
      const at = c.audio.at + take.off, need = made.has(take.sample) ? playedOf(c, take, at, s) : null;
      const part = need && made.get(take.sample)!.find(p => p.from <= need.from + 1e-3 && p.to >= need.to - 1e-3);
      return part ? onPart(take, c.start + at, s, part) : take;
    });
    const audio: AudioTake = withTakes(c.audio, takes, c.audio.spares?.now ?? 0);
    return { ...c, audio };
  };
  return { ...s, tracks: s.tracks.map(t => mapClips(t, changed)) };
}
