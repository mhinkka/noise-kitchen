// The fades of a recording on the timeline: the part they take away, shaded over the waveform, and a handle at each top corner of the clip
// to drag them with. The handles also take the arrow keys. What a drag does is in useFades.ts; the rules are in core/clipFades.ts.
import { memo } from 'react';
import type { AudioClip } from '../../core/audioClips';
import { fadeLevel, fadesOf } from '../../core/clipFades';
import { beatsBack, beatsIn, type Tempo } from '../../core/songTime';

/** Which end of a clip a fade is at. */
export type FadeEnd = 'in' | 'out';
/** What the handles do. */
export interface FadeHandlers {
  fadeDown(e: React.PointerEvent, trackId: string, clip: AudioClip, end: FadeEnd): void;
  fadeKey(e: React.KeyboardEvent, trackId: string, clip: AudioClip, end: FadeEnd): void;
}

/** In how many steps the slope is drawn. */
const STEPS = 12;
/** The part over a slope that rises from beat `from` to `to` (or falls, when `to` is before it), in a picture one high. */
const shade = (from: number, to: number) =>
  `M${from} 0L${Array.from({ length: STEPS + 1 }, (_, i) => `${(from + ((to - from) * i) / STEPS).toFixed(4)} ${(1 - fadeLevel(i / STEPS)).toFixed(3)}`).join('L')}Z`;

/** The length of a fade in words. */
const secsText = (secs: number) => (secs ? `${secs < 1 ? secs.toFixed(2) : secs.toFixed(1)} s` : 'none');
const NAMES = { in: 'Fade in', out: 'Fade out' };

/** The fades of an audio clip, with their handles. selected: whether the clip is, whose handles the keyboard can reach. */
export const ClipFades = memo(function ClipFades({ clip, trackId, tempo, selected, on }: { clip: AudioClip; trackId: string; tempo: Tempo; selected: boolean; on: FadeHandlers }) {
  const fades = fadesOf(clip, tempo), end = clip.start + clip.length;
  const beats = { in: beatsIn(tempo, clip.start, fades.in), out: beatsBack(tempo, end, fades.out) };
  return (
    <>
      {(fades.in > 0 || fades.out > 0) && (
        <svg className="tl-shade" viewBox={`0 0 ${clip.length} 1`} preserveAspectRatio="none" aria-hidden="true">
          <path d={(fades.in ? shade(0, beats.in) : '') + (fades.out ? shade(clip.length, clip.length - beats.out) : '')} />
        </svg>
      )}
      {(['in', 'out'] as const).map(e => (
        <i key={e} className={`tl-fade tl-fade-${e}`} role="slider" tabIndex={selected ? 0 : -1} aria-label={NAMES[e]} aria-valuenow={+fades[e].toFixed(2)} aria-valuemin={0} aria-valuetext={secsText(fades[e])}
          style={{ '--at': `${(beats[e] / clip.length) * 100}%` } as React.CSSProperties}
          data-tip-title={NAMES[e]} data-tip={`${secsText(fades[e])}. Drag it into the recording to make it ${e === 'in' ? 'come up slowly' : 'fade away'}, and back to the corner for no fade.`}
          onPointerDown={p => on.fadeDown(p, trackId, clip, e)} onKeyDown={k => on.fadeKey(k, trackId, clip, e)} onDoubleClick={d => d.stopPropagation()}>
          <b>{secsText(fades[e])}</b>
        </i>
      ))}
    </>
  );
});
