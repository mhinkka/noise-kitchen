// The rules of the recording editor (ui/recording): which clips of a track it shows, how near it can look at them, and playing them at half or double speed. What is done to the clips themselves is in core/clipCut.ts, clipFades.ts, clipOrder.ts and
// timeline.ts, as on the timeline: a piece of a recording is a clip like any other. See decision 126.
import { timeText } from './analysis/words';
import { isAudioClip, type AudioClip } from './audioClips';
import { MAX_TAKE_BPM, MIN_TAKE_BPM, shownOf, speedAt, withBpm } from './audioTime';
import { slotPlace } from './launchGrid';
import type { Clip, Song, Track } from './song';
import { secondsBetween, tempoAt } from './songTime';
import { ZOOMS } from './timeline';

/** The recordings of a track, in the order they play. */
export const recordingsOn = (t: Track | undefined): AudioClip[] => (t?.clips ?? []).filter(isAudioClip).sort((a, b) => a.start - b.start);

/** How much longer or shorter than its sample a piece must play for both lengths to be told, in seconds: what rounds to another hundredth. */
const SAME = 0.005;
/** How long a piece plays in the song, in seconds, and how long its whole sample is, where that differs, as when the piece is trimmed, repeated or stretched. */
export function lengthText(c: AudioClip, s: Song): string {
  const secs = secondsBetween(s, c.start, c.start + c.length), whole = c.audio.secs;
  return timeText(secs) + (Math.abs(secs - whole) < SAME ? '' : ` (whole sample ${timeText(whole)})`);
}

/** What was opened large: a clip, and for one on the timeline its track, whose other recordings the editor shows too. at: where a clip of notes starts. */
export interface Opened { clip: string; track?: string; at?: number }

/**
 * The clip to show of what was opened: the clip itself, or, once that is gone, another recording of the same track, as after an undo, or for
 * notes the clip that is there now, as after picking parts of takes made two into one; null if nothing is left. */
export function stillOpen(s: Song, { clip, track, at }: Opened): string | null {
  if (s.tracks.some(t => t.clips.some(c => c.id === clip)) || slotPlace(s, clip)) return clip;
  const t = track === undefined ? undefined : s.tracks.find(x => x.id === track);
  if (at !== undefined) return t?.clips.find(c => c.takes && c.start <= at + 1e-6 && at < c.start + c.length - 1e-6)?.id ?? null;
  return recordingsOn(t)[0]?.id ?? null;
}

/** How near and far the editor can look, in pixels to the beat: near enough to see the wave itself. */
const NEAR = [...ZOOMS, 192, 256, 384, 512, 768, 1024, 1536, 2048, 3072, 4096, 6144, 8192];
/** The widest page that every browser can lay out and scroll, in pixels. */
const MAX_WIDTH = 12e6;
/** The zooms for so many beats. */
export const recordingZooms = (beats: number): readonly number[] => NEAR.filter((z, i) => !i || z * beats <= MAX_WIDTH);

/** How much of the width a recording takes as it is opened. */
const FILLS = 0.86;
/** The zoom at which so many beats take most of a width, in pixels to the beat. */
export function zoomToFit(beats: number, width: number, zooms: readonly number[]): number {
  return Math.min(zooms[zooms.length - 1], Math.max(zooms[0], (width * FILLS) / beats));
}

/** How a recording goes beside the song: at its own speed, following the song's tempo, or that at half or double its speed. */
export type Pace = 'own' | 'follow' | 'half' | 'double';
/** The speeds that have names. */
const SPEEDS = { half: 0.5, double: 2 } as const;

/** How a clip's recording goes, and how fast it plays: 1 as it was recorded. */
export function paceNow(c: Clip, s: Song): { pace: Pace; speed: number } {
  const shown = shownOf(c, s), bpm = shown?.bpm;
  if (!bpm || !shown) return { pace: 'own', speed: 1 };
  const speed = speedAt(s, shown.from, bpm), near = (x: number) => Math.abs(speed / x - 1) < 1e-3;
  return { pace: near(SPEEDS.half) ? 'half' : near(SPEEDS.double) ? 'double' : 'follow', speed };
}

/** A clip whose recording plays at half or double its speed, at its own pitch, at the tempo the song has there. It starts where it did, and shows the same of the recording. */
export function atSpeed(c: Clip, speed: keyof typeof SPEEDS, s: Song): Clip {
  const shown = shownOf(c, s);
  return shown ? withBpm(c, Math.min(MAX_TAKE_BPM, Math.max(MIN_TAKE_BPM, tempoAt(s, shown.from) / SPEEDS[speed])), s) : c;
}

/** What the strip under the recordings shows and paints, if anything. */
export type RecLane = 'off' | 'volume' | 'pitch';
/** All of them, in the order they are offered. */
export const REC_LANES: readonly RecLane[] = ['off', 'volume', 'pitch'];
