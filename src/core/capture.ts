// Capture: writing what was just played, without having recorded it. If the user has recordings start automatically, all that is played live is kept for a
// while (audio/playedBuffer.ts). These rules say which of it is the take, and where that goes in the song. See decision 157.
import { barAt, barLineFrom, barOf } from './bars';
import { slotPlace } from './launchGrid';
import { LANES, type LaneKind, type LanePoint } from './lanes';
import { NoteRounds } from './noteRounds';
import { uid } from './patch';
import { quantizeBeat, recordLane, recordNote } from './recording';
import { recordInSlot, recordLaneInSlot, type SlotTake } from './slotRecording';
import type { Note, Song, SongLoop } from './song';
import { secondsBetween } from './songTime';
import { isTripletGrid, unswung } from './swing';
import { stepAt, type Grid } from './timeline';

/** Where something was played. run: the same while the song, or the metronome alone, runs on without a stop or a jump. */
interface PlayedAt {
  trackId: string;
  /** When it was heard, on the audio clock, in seconds. */
  time: number;
  /** The beat then: of the song, or while it stood still of the metronome, or counted from the first note. */
  at: number;
  run: string;
  /** How long the bars counted were, in beats, if the song stood still. */
  bar?: number;
  /** The loop the song went round then. */
  loop?: SongLoop;
  /** The clip of the grid that the track played then. */
  slot?: SlotTake;
}
/** A note played live. secs: how long it was held; end: the beat of its release, counted on where a loop went round. */
export interface PlayedNote extends PlayedAt { pitch: number; vel: number; secs: number; end: number }
/** A move of a wheel of the keyboard. */
export interface PlayedMove extends PlayedAt { kind: LaneKind; value: number }
/** All that is kept of what was played, in the order it was. */
export interface Played { notes: readonly PlayedNote[]; moves: readonly PlayedMove[] }

/** What was captured: the song with it, how many notes, on which tracks, and the beats it takes up. inGrid: it went into clips of the grid instead. */
export interface Captured { song: Song; notes: number; tracks: string[]; from: number; to: number; inGrid: boolean }

/** Silence this long ends a take, in bars: what was played before it is not part of the next one. */
export const PAUSE_BARS = 2;
/** How much too early a note may come for the first beat of a bar, in beats, if there is no grid: hands are not exact. */
const HASTE = 0.1;
/** The shortest note written, in beats, and the most a note may be early on a coarse grid. */
const SHORTEST = 1 / 16, EARLY = 0.5;
/** Moves of a wheel closer together than this, in beats, keep only the last. */
const WHEEL_STEP = 1 / 48;
const HAIR = 1e-6;

/** How long the round is that a note was played in, in seconds: of the loop, or of the clip of the grid. Undefined where nothing comes round. */
function roundOf(s: Song, n: PlayedNote): number | undefined {
  const clip = n.slot && slotPlace(s, n.slot.clipId)?.clip;
  if (clip) return secondsBetween(s, n.at, n.at + clip.length);
  return n.loop && secondsBetween(s, n.loop.start, n.loop.end);
}

/**
 * The notes of the take: the last ones played, back to a silence of two bars, or to where the song or the metronome was started, stopped or moved.
 * Where the song went round, only the last round of it, so that no place gets the notes of two tries.
 */
export function lastTake(s: Song, played: readonly PlayedNote[]): PlayedNote[] {
  const run = played[played.length - 1]?.run;
  let take: PlayedNote[] = [], until = -Infinity;
  for (const n of played) {
    if (n.run !== run) continue;
    const beats = PAUSE_BARS * (n.bar ?? barAt(s, n.at).length), pause = n.bar ? beats * (n.end > n.at ? n.secs / (n.end - n.at) : 60 / s.bpm) : secondsBetween(s, n.at, n.at + beats);
    if (n.time - until > pause) take = [];
    take.push(n);
    until = Math.max(until, n.time + n.secs);
  }
  const last = new Map(take.map(n => [n.trackId, n]));
  return take.filter(n => {
    const end = last.get(n.trackId)!, round = roundOf(s, end);
    return round === undefined || n.time > end.time - round + HAIR;
  });
}

/** The first bar line, from the bar of a beat on, from where all of the tracks are empty for some beats. */
export function roomFor(s: Song, trackIds: readonly string[], from: number, beats: number): number {
  const clips = s.tracks.filter(t => trackIds.includes(t.id)).flatMap(t => t.clips);
  for (let i = barAt(s, from).index; ; i++) {
    const { start } = barOf(s, i), end = barLineFrom(s, start + beats);
    if (!clips.some(c => c.start < end - HAIR && c.start + c.length > start + HAIR)) return start;
  }
}

/** The moves of one wheel over a take, in beats of the take's own clock: where the wheel was as it began, and what it did until its end. */
function wheelPoints(moves: readonly PlayedMove[], notes: readonly PlayedNote[]): LanePoint[] {
  const first = notes[0], end = Math.max(...notes.map(n => n.time + n.secs));
  const before = moves.filter(m => m.time <= first.time).pop(), out: LanePoint[] = before ? [[first.at, before.value]] : [];
  for (const m of moves) {
    if (m.time <= first.time || m.time > end || m.run !== first.run) continue;
    const last = out[out.length - 1];
    if (last && m.at >= last[0] && m.at - last[0] < WHEEL_STEP) out[out.length - 1] = [last[0], m.value]; else out.push([m.at, m.value]);
  }
  return out;
}

/** Points in a row for each round of a loop they were made in. */
function byRound(points: readonly LanePoint[]): LanePoint[][] {
  const out: LanePoint[][] = [];
  for (const [i, p] of points.entries()) if (i && p[0] >= points[i - 1][0]) out[out.length - 1].push(p); else out.push([p]);
  return out;
}

/**
 * The song with the last take of what was played written in, or undefined if nothing was. What was played along with the song goes where it was heard, as
 * a recording does. What was played to the metronome alone goes in whole bars, as counted then, to the first bar from `from` on where its tracks are empty.
 * grid: what the starts of notes snap to; takes: what was there is kept under it as a take, in place of adding to it.
 */
export function captured(s: Song, played: Played, { grid, from, takes = false }: { grid: Grid; from: number; takes?: boolean }): Captured | undefined {
  const there = (x: PlayedAt) => s.tracks.some(t => t.id === x.trackId && !t.isGroup) && (!x.slot || !!slotPlace(s, x.slot.clipId));
  const take = lastTake(s, played.notes.filter(there));
  if (!take.length) return undefined;
  const swing = isTripletGrid(stepAt(0, grid)) ? undefined : s.swing, straight = (beat: number) => unswung(beat, swing);
  const { bar } = take[0], tracks = [...new Set(take.map(n => n.trackId))];

  // To the metronome alone: from its bar that the first note is in, where one a little early for a bar belongs to it
  let shift = 0, least = 0;
  if (bar) {
    const haste = Math.max(HASTE, Math.min(EARLY, stepAt(0, grid) / 2));
    const begins = Math.floor((take[0].at + haste) / bar + HAIR) * bar;
    least = roomFor(s, tracks, from, Math.max(...take.map(n => n.end)) - begins);
    shift = least - begins;
  }
  /** The beat of the song for one of the take's clock. */
  const place = (beat: number) => Math.max(least, straight(beat + shift));

  let song = s, first = Infinity, last = 0;
  for (const trackId of tracks) {
    const own: string[] = [], apart = takes ? new NoteRounds(trackId) : undefined, mine = take.filter(n => n.trackId === trackId);
    const placed = mine.map(n => {
      const at = place(n.at), start = Math.max(least, quantizeBeat(at, grid, n.slot ? undefined : n.loop)), length = Math.max(SHORTEST, straight(n.end + shift) - straight(n.at + shift));
      const room = n.loop && !n.slot && start < n.loop.end ? Math.max(SHORTEST, n.loop.end - start) : Infinity;
      return { slot: n.slot, note: { pitch: n.pitch, vel: n.vel, start, length: Math.min(length, room) } satisfies Note };
    }).sort((a, b) => a.note.start - b.note.start);
    for (const { slot, note } of placed) {
      const id = uid('clip');
      song = slot ? recordInSlot(song, slot, note) : apart ? apart.note(note, 0)(song) : recordNote(song, trackId, note, own, id);
      own.push(id);
      first = Math.min(first, note.start);
      last = Math.max(last, note.start + note.length);
    }
    for (const kind of ['bend', 'mod'] as const) {
      const points = wheelPoints(played.moves.filter(m => m.trackId === trackId && m.kind === kind), mine);
      if (!points.some(p => p[1] !== LANES[kind].rest)) continue; // a wheel left alone
      for (const round of byRound(points.map(([b, v]): LanePoint => [place(b), v]))) {
        const start = round[0][0] - HAIR, { slot } = mine[0], id = uid('clip');
        song = slot ? recordLaneInSlot(song, slot, kind, start, round) : apart ? apart.lane({ kind, from: start, points: round }, 0)?.(song) ?? song : recordLane(song, trackId, kind, start, round, own, id);
        own.push(id);
      }
    }
    song = apart?.finish(-1)?.(song) ?? song;
  }
  return { song, notes: take.length, tracks, from: first, to: last, inGrid: take.every(n => n.slot) };
}
