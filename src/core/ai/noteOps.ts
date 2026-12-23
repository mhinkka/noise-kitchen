// The assistant's operation that changes notes where they are (changeNotes of edit_song): those of some pitches, in some bars, or all of a
// clip or a track get another pitch, loudness, length or place, or go. So a clip of a thousand notes need not be written again to swap a drum.
// humanize picks notes the same way, and varies them a little by the rules of core/humanize.ts.
import { DEFAULT_HUMAN, humanized, MOST_HUMAN, newSeed, putTargets, type HumanTarget } from '../humanize';
import { MIN_LENGTH, updateTrack, type Clip, type Note, type Song, type Track } from '../song';
import { heardClip } from '../songPlayback';
import { tempoAt } from '../songTime';
import type { Fields } from './opFields';
import { ToolInputError } from './toolInput';

/** What changes the notes, each optional. */
const CHANGES = ['toPitch', 'transpose', 'velocity', 'velocityTimes', 'length', 'shift', 'remove'];

/** Reads a pitch as Claude writes it. */
type PitchOf = (x: unknown) => number | undefined;

/** Reads a pitch for an operation, or refuses what is none. */
const pitchFor = (op: string, pitchOf: PitchOf) => (x: unknown): number => {
  const p = pitchOf(x);
  if (p === undefined) throw new ToolInputError(`${op}: “${String(x)}” is not a pitch; give one as C4, F#3, Bb2 or 0 to 127.`);
  return p;
};

/** Which notes an operation is for, by its fields pitches, fromBar and toBar. bars: whether it names bars; picks: whether it means a note that starts at a beat of the song. */
function notesMeant(s: Song, f: Fields, pitch: (x: unknown) => number): { bars: boolean; picks(n: Note, at: number): boolean } {
  const only = f.has('pitches') ? new Set(f.list('pitches').map(pitch)) : undefined;
  const from = ((f.optNum('fromBar', 1, 10_000) ?? 1) - 1) * s.beatsPerBar, to = f.has('toBar') ? (f.num('toBar', 1, 10_001) - 1) * s.beatsPerBar : Infinity;
  return { bars: f.has('fromBar') || f.has('toBar'), picks: (n, at) => (!only || only.has(n.pitch)) && at >= from && at < to };
}

const noneMatches = (op: string) => new ToolInputError(`${op}: no note there matches, so nothing was changed. read_song with the clip gives its pitches.`);

/** Humanizes notes of some clips of one track. Returns the song and how many notes were changed. */
export function applyHumanizeOp(s: Song, track: Track, clips: readonly Clip[], f: Fields, pitchOf: PitchOf): { song: Song; count: number } {
  const { picks } = notesMeant(s, f, pitchFor('humanize', pitchOf));
  const ms = f.optNum('timing', 0, MOST_HUMAN.ms) ?? DEFAULT_HUMAN.ms, vel = (f.optNum('velocity', 0, MOST_HUMAN.vel * 100) ?? DEFAULT_HUMAN.vel * 100) / 100;
  if (!ms && !vel) throw new ToolInputError('humanize: with timing and velocity both 0 nothing would change.');
  const targets = clips.flatMap((written): HumanTarget[] => {
    const clip = heardClip(s, written), size = clip.loop ?? clip.length;
    const notes = clip.notes.filter(n => n.start >= 0 && n.start < size && picks(n, clip.start + n.start));
    return notes.length ? [{ trackId: track.id, clip, notes, bpm: tempoAt(s, clip.start) }] : [];
  });
  if (!targets.length) throw noneMatches('humanize');
  return { song: putTargets(s, targets, humanized(targets, { ms, vel }, newSeed())), count: targets.reduce((sum, t) => sum + t.notes.length, 0) };
}

/** Applies changeNotes to some clips of one track. Returns the song and how many notes were changed. */
export function applyNoteOp(s: Song, track: Track, clips: readonly Clip[], f: Fields, pitchOf: PitchOf): { song: Song; count: number; removed: boolean } {
  const pitch = pitchFor('changeNotes', pitchOf);
  if (!CHANGES.some(k => f.has(k))) throw new ToolInputError(`changeNotes needs what to change: ${CHANGES.join(', ')}.`);
  const { bars, picks } = notesMeant(s, f, pitch);
  const toPitch = f.has('toPitch') ? pitch(f.raw('toPitch')) : undefined, up = f.optNum('transpose', -127, 127) ?? 0;
  const vel = f.optNum('velocity', 1, 100), times = f.optNum('velocityTimes', 1, 1000) ?? 100;
  const length = f.optNum('length', MIN_LENGTH, 10_000), shift = f.optNum('shift', -10_000, 10_000) ?? 0, remove = f.optBool('remove') ?? false;
  if (!Number.isInteger(up)) throw new ToolInputError('changeNotes: “transpose” is in whole semitones.');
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
      if (!picks(n, at) || (bars && !inside)) return [n];
      if (inside) count++;
      return remove ? [] : [change(n)];
    });
    return [c.id, { ...heard, notes }] as const;
  }));
  if (!count) throw noneMatches('changeNotes');
  return { song: updateTrack(s, track.id, t => ({ ...t, clips: t.clips.map(c => done.get(c.id) ?? c) })), count, removed: remove };
}
