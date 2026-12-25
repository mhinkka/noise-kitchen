// An audio clip's recording drawn as a waveform, where it plays in the clip: once, or in every round of a repeating clip.
import { memo, useMemo, useSyncExternalStore } from 'react';
import { takeBeats, type AudioTake } from '../../core/audioClips';
import { paceOf } from '../../core/audioTime';
import type { Clip } from '../../core/song';
import type { Tempo } from '../../core/songTime';
import { firstSound } from '../../core/takeRounds';
import { takePeaks, type Peaks } from './takePeaks';

/** Most rounds of a repeating clip that are drawn. */
const MAX_ROUNDS = 64;
/** How many points of the waveform a pixel gets at most. */
const PER_PIXEL = 1;

/** The bins of a recording that show between two beats, when the whole of it lies from beat `x0` to `x1`; undefined if none does. */
export function shownBins(bins: number, x0: number, x1: number, from: number, to: number): { first: number; end: number } | undefined {
  const at = (beat: number) => ((beat - x0) / (x1 - x0)) * bins;
  const first = Math.max(0, Math.floor(at(from))), end = Math.min(bins, Math.ceil(at(to)));
  return end > first ? { first, end } : undefined;
}

/** The bins from `first` to `end` of a recording that plays backwards, counted from its other end. */
export function turned({ values, bins }: Pick<Peaks, 'values' | 'bins'>, first: number, end: number): Float32Array {
  const out = new Float32Array(2 * (end - first));
  for (let i = first; i < end; i++) for (const side of [0, 1]) out[2 * (i - first) + side] = values[2 * (bins - 1 - i) + side];
  return out;
}

/** The outline of a recording's peaks from beat `x0` to `x1`, in `points` steps, between −1 (bottom) and 1 (top). */
export function outline(p: Pick<Peaks, 'values' | 'bins'>, x0: number, x1: number, points: number): string {
  const n = Math.max(2, Math.min(points, p.bins)), top: string[] = [], bottom: string[] = [];
  for (let i = 0; i < n; i++) {
    const from = Math.floor((i * p.bins) / n), to = Math.max(from + 1, Math.floor(((i + 1) * p.bins) / n));
    let lo = 0, hi = 0;
    for (let b = from; b < to; b++) { lo = Math.min(lo, p.values[2 * b]); hi = Math.max(hi, p.values[2 * b + 1]); }
    const x = (x0 + ((x1 - x0) * i) / (n - 1)).toFixed(3);
    top.push(`${x} ${(-hi).toFixed(3)}`);
    bottom.push(`${x} ${(-lo).toFixed(3)}`);
  }
  return `M${top.join('L')}L${bottom.reverse().join('L')}Z`;
}

/** The waveform of an audio clip. zoom: pixels to the beat; tempo: the song's, as a recording may keep its own speed. */
export const ClipWave = memo(function ClipWave({ clip, take, zoom, tempo }: { clip: Clip; take: AudioTake; zoom: number; tempo: Tempo }) {
  const peaks = useSyncExternalStore(takePeaks.subscribe, () => takePeaks.get(take.sample));
  const d = useMemo(() => {
    if (typeof peaks === 'string') return '';
    const size = clip.loop ?? clip.length, rounds = clip.loop ? Math.min(MAX_ROUNDS, Math.ceil(clip.length / size)) : 1, paths: string[] = [];
    for (let k = 0; k < rounds; k++) {
      const anchor = firstSound(tempo, clip.start + k * size, take) - clip.start, beats = takeBeats(paceOf(tempo, take), clip.start + anchor, peaks.secs);
      // Only what shows, as a take of several rounds is drawn once for each
      const shown = shownBins(peaks.bins, anchor, anchor + beats, k * size, Math.min((k + 1) * size, clip.length));
      if (!shown) continue;
      const { first, end } = shown, each = beats / peaks.bins, part = { values: take.back ? turned(peaks, first, end) : peaks.values.subarray(2 * first, 2 * end), bins: end - first };
      paths.push(outline(part, anchor + first * each, anchor + end * each, Math.round((end - first) * each * zoom * PER_PIXEL)));
    }
    return paths.join('');
  }, [peaks, clip, take, zoom, tempo]);
  if (peaks === 'missing') return <span className="tl-missing" title="This recording is not in this browser: open the song’s file to bring it back.">Recording missing</span>;
  const gain = take.gain ?? 1;
  return (
    <svg className="tl-wave" viewBox={`0 ${-1 / gain} ${clip.length} ${2 / gain}`} preserveAspectRatio="none" aria-hidden="true">
      {d && <path d={d} />}
    </svg>
  );
});
