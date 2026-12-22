// The clips that a take from the microphone becomes. One recorded while the song went round a loop lies over the loop, and knows its rounds;
// what was played before the loop began is a clip of its own before it. Pure rules; ui/useRecording.ts writes the clips in.
import { audioClip } from './audioClips';
import type { BeatRange } from './passage';
import type { Clip } from './song';
import { beatsIn, secondsBetween, type Tempo } from './songTime';
import { bestRound, type Rounds } from './takeRounds';

/** Where a take lies in the song. */
export interface TakePlace {
  /** The beat its first sound was played on. */
  beat: number;
  secs: number;
  /** The beat it may last up to, if a passage or a loop ends it. */
  until?: number;
  /** The loop the song went round all the while. */
  loop?: BeatRange;
}

/** Slack for comparing beats. */
const HAIR = 1e-6;
/** The least that a round begun must hold to be kept, in seconds: less is only how long it took to press Stop. */
const SLIVER = 1;

/** The rounds of a take over a loop, or undefined if it holds only one. */
function roundsOf(t: Tempo, { beat, secs }: TakePlace, loop: BeatRange): Rounds | undefined {
  const first = secondsBetween(t, beat, loop.to), each = secondsBetween(t, loop.from, loop.to), after = secs - first;
  if (!(first > 0) || !(each > 0) || after <= 0) return undefined;
  const whole = Math.floor(after / each), count = 1 + whole + (after - whole * each >= Math.min(SLIVER, each / 2) ? 1 : 0);
  if (count < 2) return undefined;
  const r = { first, each, count, now: 0 };
  return { ...r, now: bestRound(r, secs) };
}

/** The clips of a take whose sound is kept as a sample, in the order they lie in the song. */
export function recordedClips(t: Tempo, place: TakePlace, sample: string): Clip[] {
  const { beat, secs, until, loop } = place, take = { sample, secs }, all = audioClip(t, beat, take);
  const rounds = loop && beat < loop.to - HAIR ? roundsOf(t, place, loop) : undefined;
  if (!rounds || !loop) return [until === undefined ? all : { ...all, length: Math.min(all.length, until - beat) }];
  const over = audioClip(t, loop.from, take), clip: Clip = { ...over, length: loop.to - loop.from, audio: { ...over.audio!, rounds } };
  return beat < loop.from - HAIR ? [{ ...all, length: loop.from - beat }, clip] : [clip];
}

/** The beat that a take should be at so many seconds after its first sound, if the song has gone round the loop all the while. */
export function beatInTake(t: Tempo, beat: number, loop: BeatRange | undefined, secs: number): number {
  const first = loop && beat < loop.to ? secondsBetween(t, beat, loop.to) : Infinity;
  return secs < first || !loop ? beat + beatsIn(t, beat, secs) : loop.from + beatsIn(t, loop.from, (secs - first) % secondsBetween(t, loop.from, loop.to));
}
