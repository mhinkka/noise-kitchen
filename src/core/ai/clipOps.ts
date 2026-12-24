// The assistant's operations that cut, fade and fit clips (part of edit_song): splitting a clip at a place, the fades of a recording, and
// fitting one to the song's tempo. The rules are in core/clipCut.ts, core/clipFades.ts and core/audioTime.ts.
import { barAt, barOfBeat, beatOfBar } from '../bars';
import { isAudioClip, MAX_TAKE_SECS } from '../audioClips';
import { MAX_SPEED, MIN_SPEED, shownOf, speedAt, withBpm } from '../audioTime';
import { splitClips, splitsAt } from '../clipCut';
import { withFades } from '../clipFades';
import { bpmOf, guessBeats } from '../loopTempo';
import { tempoAt } from '../songTime';
import { putClip, trackName, type Clip, type Song, type Track } from '../song';
import type { Fields } from './opFields';
import { ToolInputError } from './toolInput';

/** The names of these operations. */
export const CLIP_OPS = ['splitClip', 'setFades', 'fitTempo'] as const;
/** One of them. */
export type ClipOp = typeof CLIP_OPS[number];
/** Whether an operation is one of them. */
export const isClipOp = (op: string): op is ClipOp => (CLIP_OPS as readonly string[]).includes(op);

/** Applies one of these to a clip: the song after it, what it did in the user's words, and the ids of the clips it made. */
export function applyClipOp(s: Song, op: ClipOp, { track, clip }: { track: Track; clip: Clip }, f: Fields): { song: Song; text: string; made: string[] } {
  const where = `on “${trackName(track)}”`;
  if (op === 'splitClip') {
    const bar = f.num('bar', 1, 10_000), beat = beatOfBar(s, bar);
    if (!splitsAt(clip, beat)) {
      const at = (b: number) => Math.round(barOfBeat(s, b) * 1000) / 1000;
      throw new ToolInputError(`Bar ${bar} is not inside the clip ${clip.id}, which goes from bar ${at(clip.start)} to ${at(clip.start + clip.length)}.`);
    }
    const { song, after } = splitClips(s, [clip.id], beat);
    return { song, text: `Split a clip ${where} at bar ${bar}`, made: after };
  }
  if (op === 'fitTempo') return fitTempo(s, track, clip, f);
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes; only recordings fade. For notes, draw a line for the volume of the track with setLine.`);
  const fadeIn = f.optNum('in', 0, MAX_TAKE_SECS), fadeOut = f.optNum('out', 0, MAX_TAKE_SECS);
  if (fadeIn === undefined && fadeOut === undefined) throw new ToolInputError('setFades needs “in” or “out”, in seconds.');
  return { song: putClip(s, track.id, withFades(clip, { in: fadeIn, out: fadeOut })), text: `Changed the fades of a recording ${where}`, made: [] };
}

/** Fits a recording to the song's tempo, or gives it its own speed back. */
function fitTempo(s: Song, track: Track, clip: Clip, f: Fields): { song: Song; text: string; made: string[] } {
  const where = `on “${trackName(track)}”`, own = f.optBool('own'), given = f.optNum('beats', 0.25, 10_000), shown = shownOf(clip, s);
  if (!isAudioClip(clip) || !shown) throw new ToolInputError(`The clip ${clip.id} holds no recording; notes follow the tempo as they are.`);
  if (own) {
    if (given !== undefined) throw new ToolInputError('fitTempo takes “beats” or “own”, not both.');
    return { song: putClip(s, track.id, withBpm(clip, undefined, s)), text: `Gave a recording ${where} its own speed back`, made: [] };
  }
  const here = tempoAt(s, shown.from), { beats, bpm } = given === undefined ? guessBeats(shown.secs, here, barAt(s, shown.from).length) : { beats: given, bpm: bpmOf(given, shown.secs) };
  const speed = speedAt(s, shown.from, bpm), n = Math.round(beats * 100) / 100;
  if (speed < MIN_SPEED || speed > MAX_SPEED) {
    throw new ToolInputError(`${n} beats would make it ${Math.round(bpm)} bpm, too far from the song’s ${Math.round(here)}: a recording can go from half to double its speed.`);
  }
  return { song: putClip(s, track.id, withBpm(clip, bpm, s)), text: `Fitted a recording ${where} to the tempo, as ${n} beats`, made: [] };
}
