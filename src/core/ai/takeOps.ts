// The assistant's operations for the takes of recordings (part of edit_song): picking which take plays in some bars, laying a recording over those
// under it as takes, and letting go of the takes that do not play. The rules are in core/takePicking.ts and core/takeChoices.ts.
import { beatOfBar } from '../bars';
import { isAudioClip } from '../audioClips';
import { putClip, trackName, type Clip, type Song, type Track } from '../song';
import { choiceCount, withoutSpares } from '../takeChoices';
import { canStack, pickTake, stackTakes } from '../takePicking';
import type { Fields } from './opFields';
import { ToolInputError, trackIn } from './toolInput';

/** The names of these operations. */
export const TAKE_OPS = ['pickTake', 'stackTakes', 'keepTake'] as const;
/** One of them. */
export type TakeOp = typeof TAKE_OPS[number];
/** Whether an operation is one of them. */
export const isTakeOp = (op: string): op is TakeOp => (TAKE_OPS as readonly string[]).includes(op);

/** What one of these did: the song after it, what was done in the user's words, and to which track and clip. */
export interface TakeOpDone { song: Song; text: string; track: string; clip?: string }

const quote = (t: Track) => `“${trackName(t)}”`;

/** Applies one of these. clipIn: finds a clip and its track by the clip's id, or refuses it. */
export function applyTakeOp(s: Song, op: TakeOp, f: Fields, clipIn: (id: string) => { track: Track; clip: Clip }): TakeOpDone {
  if (op === 'pickTake') return pick(s, f);
  const { track, clip } = clipIn(f.str('clip'));
  if (!isAudioClip(clip)) throw new ToolInputError(`The clip ${clip.id} holds notes; only recordings have takes.`);
  const at = { track: track.id, clip: clip.id };
  if (op === 'keepTake') {
    if (!clip.audio.spares) throw new ToolInputError(`The clip ${clip.id} keeps no other recording. The rounds of one recorded over a loop are one recording, and stay.`);
    return { song: putClip(s, track.id, withoutSpares(clip)), text: `Kept only the take that plays in a clip on ${quote(track)}`, ...at };
  }
  if (!canStack(s, [clip.id])) throw new ToolInputError(`The clip ${clip.id} lies over no other recording on ${quote(track)}, or repeats. Move it over them with moveClip first; repeating clips cannot be stacked.`);
  return { song: stackTakes(s, [clip.id]), text: `Stacked recordings on ${quote(track)} as takes`, ...at };
}

/** Has a take play in some bars of a track, or wherever there is one. */
function pick(s: Song, f: Fields): TakeOpDone {
  const t = trackIn(s, f.str('track')), take = f.whole('take', 1, 100_000), first = f.optNum('fromBar', 1, 10_000), last = f.optNum('toBar', 1, 10_001);
  const from = beatOfBar(s, first ?? 1), to = last === undefined ? Infinity : beatOfBar(s, last);
  if (to <= from) throw new ToolInputError('pickTake: “toBar” must be after “fromBar”. To pick bar 3 alone, give fromBar 3 and toBar 4.');
  const most = t.clips.reduce((n, c) => (isAudioClip(c) && c.start < to && c.start + c.length > from ? Math.max(n, choiceCount(c.audio)) : n), 0);
  if (most < 2) throw new ToolInputError(`${quote(t)} has no takes to choose from there. read_song with the track tells which clips have.`);
  if (take > most) throw new ToolInputError(`${quote(t)} has at most ${most} takes there.`);
  const song = pickTake(s, t.id, take - 1, { from, to });
  if (song === s) throw new ToolInputError(`Take ${take} of ${quote(t)} plays there already.`);
  const where = first === undefined && last === undefined ? '' : last === undefined ? ` from bar ${first}` : ` from bar ${first ?? 1} to ${last}`;
  return { song, text: `Picked take ${take} on ${quote(t)}${where}`, track: t.id };
}
