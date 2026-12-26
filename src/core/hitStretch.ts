// Stretching recordings between their hits, so that each hit comes to the grid and the sound goes on from one to the next, without gaps or
// cuts. The clip stays whole and gets paces: the tempo each part was played at (AudioTake.paces), which core/stretch.ts follows. The pieces
// of a cut recording are treated as one: where one begins moves, and the one before it is stretched up to there. Pure rules. See decision 135.
import { isAudioClip, type AudioClip } from './audioClips';
import { MAX_PACES, MAX_SPEED, MIN_SPEED, paceOf } from './audioTime';
import { startsOnBeat, startsOnGrid, type Hit } from './hits';
import { MIN_LENGTH, putClip, type Clip, type Song } from './song';
import { beatsIn, secondsBetween, tempoAt, type Tempo } from './songTime';
import { startingAt } from './takeChoices';
import { firstSound } from './takeRounds';
import { snapTo, type Grid } from './timeline';

/** How near to its start a hit counts as the one a piece begins with, in seconds: before it for one just cut away, after it for the edge of a cut. */
const BEFORE = 0.004, AFTER = 0.015;
const HAIR = 1e-6;
const tidy = (x: number) => Math.round(x * 1e6) / 1e6;

/** A moment of a recording, in seconds as it plays, and the beat of the song it comes at. */
interface Pin { secs: number; beat: number }

/** Where a clip, or the first round of it, begins and ends to sound: in beats, and in seconds of the recording as it plays. */
function soundOf(c: AudioClip, t: Tempo) {
  const first = firstSound(t, c.start, c.audio), pace = paceOf(t, c.audio, first), from = Math.max(c.start, first);
  const all = beatsIn(pace, first, c.audio.secs), to = Math.min(c.start + Math.min(c.loop ?? c.length, c.length), first + all);
  return { first, pace, all, from: { beat: from, secs: secondsBetween(pace, first, from) }, to: { beat: to, secs: secondsBetween(pace, first, to) } };
}

/** The hits in seconds as the recording plays, which backwards is counted from its end. */
const played = (c: AudioClip, hits: readonly Hit[]) => hits.map(h => ({ secs: c.audio.back ? c.audio.secs - h.at : h.at, strength: h.strength }));

/** Whether a clip begins with a hit, which then belongs on the grid. */
function struck(c: AudioClip, t: Tempo, hits: readonly Hit[]): boolean {
  const { first, from } = soundOf(c, t);
  return first <= c.start + HAIR && played(c, hits).some(h => h.secs > from.secs - BEFORE && h.secs < from.secs + AFTER);
}

/** A clip put at a beat and made so long, its hits on the grid, or undefined if there is nothing to stretch. */
function stretched(c: AudioClip, start: number, end: number, t: Tempo, hits: readonly Hit[], grid: Grid): AudioClip | undefined {
  const { first, pace, all, from, to } = soundOf(c, t), sounds = c.start + Math.min(c.loop ?? c.length, c.length);
  if (to.secs - from.secs <= 0) return undefined;
  // Every round of a repeating clip stays as long as it is; of one that does not repeat, the end is where it is asked for
  const last = c.loop ? to.beat + start - c.start : to.beat < sounds - HAIR ? to.beat : end, pins: Pin[] = [{ secs: from.secs, beat: from.beat + start - c.start }, { secs: to.secs, beat: last }];
  if (pins[1].beat - pins[0].beat < HAIR) return undefined;
  const fits = (a: Pin, b: Pin) => {
    const beats = b.beat - a.beat, speed = beats > HAIR ? (b.secs - a.secs) / secondsBetween(t, a.beat, b.beat) : 0;
    return speed >= MIN_SPEED && speed <= MAX_SPEED;
  };
  // The strongest first: a weaker one that would come to the same place, or need too much stretching, goes along with what is around it
  for (const { secs } of played(c, hits).filter(h => h.secs > from.secs + AFTER && h.secs < to.secs - AFTER).sort((a, b) => b.strength - a.strength)) {
    if (pins.length >= MAX_PACES - 2) break;
    const i = pins.findIndex(p => p.secs > secs), pin = { secs, beat: snapTo(first + beatsIn(pace, first, secs), grid) };
    if (i > 0 && fits(pins[i - 1], pin) && fits(pin, pins[i])) pins.splice(i, 0, pin);
  }
  // What lies before and after what is heard keeps the pace it had, so that the clip can still be made longer
  const before = from.beat - first, rest = c.audio.secs - to.secs, begins = pins[0].beat - before;
  const way = [...(from.secs > HAIR && before > HAIR ? [{ secs: 0, beat: begins }] : []), ...pins, ...(rest > HAIR ? [{ secs: c.audio.secs, beat: last + first + all - to.beat }] : [])];
  const paces = way.slice(1).map((p, i) => ({ beat: way[i].beat - begins, bpm: ((p.beat - way[i].beat) * 60) / (p.secs - way[i].secs) }));
  // Rounds are told by their time from the front, at one pace: only the one that plays is left
  const { rounds: _rounds, ...audio } = startingAt(c.audio, tidy(begins - start) || 0);
  const length = c.loop ? c.length : tidy(end - start);
  return { ...c, start, length, audio: { ...audio, bpm: audio.bpm ?? tempoAt(t, from.beat), paces } };
}

/**
 * Recordings of one track stretched so that their hits come to the grid: those that change. One that begins with a hit is moved to the grid
 * with it, and one that ends where the next begins goes on ending there; other ends stay. hits: those of a sample to put there.
 */
export function stretchedToGrid(clips: readonly Clip[], ids: readonly string[], t: Tempo, hits: (sample: string) => readonly Hit[], grid: Grid): AudioClip[] {
  if (!grid) return [];
  const row = clips.filter(isAudioClip).sort((a, b) => a.start - b.start), named = (c: Clip) => ids.includes(c.id);
  const starts = startsOnGrid(row, c => named(c) && !startsOnBeat(c, t, grid) && struck(c, t, hits(c.audio.sample)), grid);
  return row.flatMap((c, i) => {
    if (!named(c)) return [];
    const next = row[i + 1], ends = c.start + c.length, on = starts[i + 1];
    const end = !next || ends > next.start + HAIR ? ends : ends > next.start - HAIR ? on : Math.min(ends, on);
    const made = stretched(c, starts[i], Math.max(end, starts[i] + MIN_LENGTH), t, hits(c.audio.sample), grid);
    return made && !same(made, c, t) ? [made] : [];
  });
}

/** Whether a stretched clip plays just as it did. */
function same(a: AudioClip, b: AudioClip, t: Tempo): boolean {
  if (Math.abs(a.start - b.start) > HAIR || Math.abs(a.length - b.length) > HAIR) return false;
  const was = soundOf(b, t), now = firstSound(t, a.start, a.audio), pace = paceOf(t, a.audio, now);
  return a.audio.paces!.every(p => Math.abs(secondsBetween(pace, now, now + p.beat) - (now + p.beat < was.first ? 0 : secondsBetween(was.pace, was.first, now + p.beat))) < 4e-3);
}

/** The song with these recordings stretched so that their hits are on the grid, on each track by itself; the same song if they are already. */
export function stretchToGrid(s: Song, ids: readonly string[], hits: (sample: string) => readonly Hit[], grid: Grid): Song {
  // A hit that found no place at first may be near a free one now that those around it have moved. So again, until doing it once more changes nothing
  let now = s;
  for (let k = 0; k < MOST_ROUNDS; k++) {
    const next = onceMore(now, ids, hits, grid);
    if (next === now) break;
    now = next;
  }
  return now;
}
/** How often that is tried at most. */
const MOST_ROUNDS = 8;

const onceMore = (s: Song, ids: readonly string[], hits: (sample: string) => readonly Hit[], grid: Grid): Song =>
  s.tracks.reduce((x, t) => (t.clips.some(c => ids.includes(c.id)) ? stretchedToGrid(t.clips, ids, s, hits, grid).reduce((y, c) => putClip(y, t.id, c), x) : x), s);
