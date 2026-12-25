// The rules of the recording editor (ui/recording): which clips of a track it shows, how near it can look at them, how high the line of their
// volume lies, and playing them at half or double speed. What is done to the clips themselves is in core/clipCut.ts, clipFades.ts, clipOrder.ts and
// timeline.ts, as on the timeline: a piece of a recording is a clip like any other. See decision 126.
import { isAudioClip, MAX_CLIP_GAIN, type AudioClip } from './audioClips';
import { MAX_TAKE_BPM, MIN_TAKE_BPM, shownOf, speedAt, withBpm } from './audioTime';
import { slotPlace } from './launchGrid';
import type { Clip, Song, Track } from './song';
import { tempoAt } from './songTime';
import { ZOOMS } from './timeline';

/** The recordings of a track, in the order they play. */
export const recordingsOn = (t: Track | undefined): AudioClip[] => (t?.clips ?? []).filter(isAudioClip).sort((a, b) => a.start - b.start);

/** What was opened large: a clip, and for a recording on the timeline its track, whose other recordings the editor shows too. */
export interface Opened { clip: string; track?: string }

/** The clip to show of what was opened: the clip itself, or, once that is gone, another recording of the same track, as after an undo; null if nothing is left. */
export function stillOpen(s: Song, { clip, track }: Opened): string | null {
  if (s.tracks.some(t => t.clips.some(c => c.id === clip)) || slotPlace(s, clip)) return clip;
  return recordingsOn(track === undefined ? undefined : s.tracks.find(t => t.id === track))[0]?.id ?? null;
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

/** How the line of the volume is bent: enough to have room both for what is a little softer and for silence. */
const BEND = 4;
/** How far down a piece the line of its volume lies, from 0 at the top, for the loudest, to 1. */
export const lineOfGain = (gain: number) => 1 - (Math.min(MAX_CLIP_GAIN, Math.max(0, gain)) / MAX_CLIP_GAIN) ** (1 / BEND);
/** The volume whose line lies that far down. */
export const gainOfLine = (down: number) => (1 - Math.min(1, Math.max(0, down))) ** BEND * MAX_CLIP_GAIN;

/** How a recording goes beside the song: at its own speed, following the song's tempo, or that at half or double its speed. */
export type Pace = 'own' | 'follow' | 'half' | 'double';
/** The speeds that have names. */
const SPEEDS = { half: 0.5, double: 2 } as const;

/** How a clip's recording goes, and how fast it plays: 1 as it was recorded. */
export function paceNow(c: Clip, s: Song): { pace: Pace; speed: number } {
  const shown = shownOf(c, s), bpm = c.audio?.bpm;
  if (!bpm || !shown) return { pace: 'own', speed: 1 };
  const speed = speedAt(s, shown.from, bpm), near = (x: number) => Math.abs(speed / x - 1) < 1e-3;
  return { pace: near(SPEEDS.half) ? 'half' : near(SPEEDS.double) ? 'double' : 'follow', speed };
}

/** A clip whose recording plays at half or double its speed, at its own pitch, at the tempo the song has there. It starts where it did, and shows the same of the recording. */
export function atSpeed(c: Clip, speed: keyof typeof SPEEDS, s: Song): Clip {
  const shown = shownOf(c, s);
  return shown ? withBpm(c, Math.min(MAX_TAKE_BPM, Math.max(MIN_TAKE_BPM, tempoAt(s, shown.from) / SPEEDS[speed])), s) : c;
}
