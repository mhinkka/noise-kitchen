// The assistant's operation that changes notes where they are (changeNotes of edit_song): those of some pitches, in some bars, or all of a
// clip or a track get another pitch, loudness, length or place, or go. So a clip of a thousand notes need not be written again to swap a drum.
import { MIN_LENGTH, updateTrack, type Clip, type Note, type Song, type Track } from '../song';
import { heardClip } from '../songPlayback';
import type { Fields } from './opFields';
import { ToolInputError } from './toolInput';

/** What changes the notes, each optional. */
const CHANGES = ['toPitch', 'transpose', 'velocity', 'velocityTimes', 'length', 'shift', 'remove'];

/** Applies it to some clips of one track. pitchOf: reads a pitch as Claude writes it. Returns the song and how many notes were changed. */
export function applyNoteOp(s: Song, track: Track, clips: readonly Clip[], f: Fields, pitchOf: (x: unknown) => number | undefined): { song: Song; count: number; removed: boolean } {
  const pitch = (x: unknown): number => {
    const p = pitchOf(x);
    if (p === undefined) throw new ToolInputError(`changeNotes: “${String(x)}” is not a pitch; give one as C4, F#3, Bb2 or 0 to 127.`);
    return p;
  };
  if (!CHANGES.some(k => f.has(k))) throw new ToolInputError(`changeNotes needs what to change: ${CHANGES.join(', ')}.`);
  const only = f.has('pitches') ? new Set(f.list('pitches').map(pitch)) : undefined;
  const from = ((f.optNum('fromBar', 1, 10_000) ?? 1) - 1) * s.beatsPerBar, to = f.has('toBar') ? (f.num('toBar', 1, 10_001) - 1) * s.beatsPerBar : Infinity;
  const toPitch = f.has('toPitch') ? pitch(f.raw('toPitch')) : undefined, up = f.optNum('transpose', -127, 127) ?? 0;
  const vel = f.optNum('velocity', 1, 100), times = f.optNum('velocityTimes', 1, 1000) ?? 100;
  const length = f.optNum('length', MIN_LENGTH, 10_000), shift = f.optNum('shift', -10_000, 10_000) ?? 0, remove = f.optBool('remove') ?? false;
  if (!Number.isInteger(up)) throw new ToolInputError('changeNotes: “transpose” is in whole semitones.');
  const bars = f.has('fromBar') || f.has('toBar');
  let count = 0;
  const change = (n: Note): Note => {
    const next = (toPitch ?? n.pitch) + up;
    if (next < 0 || next > 127) throw new ToolInputError('changeNotes: a note would leave the range of 0 to 127.');
    return { pitch: next, start: n.start + shift, length: length ?? n.length, vel: Math.min(1, Math.max(0.01, (vel === undefined ? n.vel : vel / 100) * times / 100)) };
  };
  const done = new Map(clips.map(c => {
    const heard = heardClip(s, c), size = c.loop ?? c.length;
    const notes = heard.notes.flatMap(n => {
      const at = c.start + n.start, inside = n.start >= 0 && n.start < size;
      if ((only && !only.has(n.pitch)) || at < from || at >= to || (bars && !inside)) return [n];
      if (inside) count++;
      return remove ? [] : [change(n)];
    });
    return [c.id, { ...heard, notes }] as const;
  }));
  if (!count) throw new ToolInputError('changeNotes: no note there matches, so nothing was changed. read_song with the clip gives its pitches.');
  return { song: updateTrack(s, track.id, t => ({ ...t, clips: t.clips.map(c => done.get(c.id) ?? c) })), count, removed: remove };
}
