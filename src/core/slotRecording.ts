// Recording into the grid of clips to launch: where in a clip there something played while it goes round belongs, and how long a new one becomes. Pure rules.
import { audioClip } from './audioClips';
import { barAt } from './bars';
import { changeSlot, slotPlace } from './launchGrid';
import { changeInSlot } from './slotSong';
import { recordLane, recordNote } from './recording';
import type { LaneKind, LanePoint } from './lanes';
import type { BeatRange } from './passage';
import type { Note, Song } from './song';

/** How long the clip is that a recording goes into until it is ended, in beats: so long that it does not start over. */
export const OPEN_END = 4096;

/** A clip of the grid being recorded into, and the beat of the song where it began. */
export interface SlotTake { trackId: string; clipId: string; from: number }

/** The beat of the clip for a beat of the song. What was played a hair before it began belongs to its start. */
function beatIn(s: Song, { clipId, from }: SlotTake, beat: number): number {
  const length = slotPlace(s, clipId)?.clip.length ?? OPEN_END;
  return Math.max(0, beat - from) % length;
}

/** The song with a recorded note in the clip. */
export const recordInSlot = (s: Song, to: SlotTake, note: Note): Song =>
  changeInSlot(s, to.clipId, own => recordNote(own, to.trackId, { ...note, start: beatIn(s, to, note.start) }, [], '', to.clipId));

/** The song with moves of a wheel in the clip, those of each round written over what was there. */
export function recordLaneInSlot(s: Song, to: SlotTake, kind: LaneKind, from: number, points: readonly LanePoint[]): Song {
  const inside = points.map(([b, v]): LanePoint => [beatIn(s, to, b), v]), turn = inside.findIndex((p, i) => i > 0 && p[0] < inside[i - 1][0]);
  const rounds = turn < 0 ? [inside] : [inside.slice(0, turn), inside.slice(turn)];
  return changeInSlot(s, to.clipId, own => rounds.reduce((x, ps, i) => recordLane(x, to.trackId, kind, i ? 0 : Math.min(ps[0][0], beatIn(s, to, from)), ps, [], '', to.clipId), own));
}

/** The song with the clip ended, `beats` after it began, or in whole bars around what is in it. One with nothing in it goes again. */
export function endSlotTake(s: Song, { clipId }: SlotTake, beats?: number): Song {
  return changeSlot(s, clipId, c => {
    const bar = barAt(s, 0).length, last = Math.max(0, ...c.notes.map(n => n.start + n.length));
    return { ...c, length: Math.max(bar, beats ?? Math.ceil(last / bar - 1e-3) * bar) };
  });
}

/** The song with a recording from the microphone as the clip that was kept for it, as long as from its first beat to the last. */
export const putSlotTake = (s: Song, { clipId, from }: SlotTake, take: { sample: string; secs: number }, { to }: Pick<BeatRange, 'to'>): Song =>
  changeSlot(s, clipId, c => ({ ...audioClip(s, 0, take), id: c.id, start: 0, length: to - from }));
