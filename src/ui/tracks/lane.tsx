// One track's lane on the timeline, with its clips: notes as little bars, recordings as waveforms.
import { memo, useMemo } from 'react';
import { LANE_KINDS, LANES } from '../../core/lanes';
import type { Clip, Track } from '../../core/song';
import { notesStarting } from '../../core/songPlayback';
import { isAudioClip } from '../../core/audioClips';
import { barBeat, type Tempo } from '../../core/songTime';
import { ClipWave } from './clipWave';

/** Most rounds of a repeating clip whose notes are drawn. */
const MAX_ROUNDS = 64;

/** A clip's notes as little bars, highest on top. */
const ClipNotes = memo(function ClipNotes({ clip }: { clip: Clip }) {
  const shape = useMemo(() => {
    const at0 = { ...clip, start: 0 };
    const notes = notesStarting([at0], 0, clip.loop ? Math.min(clip.length, clip.loop * MAX_ROUNDS) : clip.length);
    if (!notes.length) return null;
    const pitches = notes.map(n => n.pitch), top = Math.max(...pitches, Math.min(...pitches) + 11), rows = top - Math.min(...pitches) + 1;
    return { rows, d: notes.map(n => `M${n.start} ${top - n.pitch}h${n.end - n.start}v.8H${n.start}z`).join('') };
  }, [clip]);
  return shape && (
    <svg className="tl-notes" viewBox={`0 0 ${clip.length} ${shape.rows}`} preserveAspectRatio="none" aria-hidden="true"><path d={shape.d} /></svg>
  );
});

/** What a lane's clips do when pressed (see useClips). */
export interface LaneHandlers {
  laneDown(e: React.PointerEvent, trackId: string): void;
  clipDown(e: React.PointerEvent, trackId: string, clip: Clip): void;
  edgeDown(e: React.PointerEvent, trackId: string, clip: Clip, edge: 'start' | 'end'): void;
  /** A double click on an empty place, at screen x. */
  onAdd(trackId: string, x: number): void;
  /** A double click on a clip. */
  onOpen(clipId: string): void;
  /** A right click, on a clip or an empty place. */
  onMenu(e: React.MouseEvent, trackId: string, clip?: Clip): void;
}

/** A track's lane. open: the clip whose notes are shown; hint: shown while it is empty. */
export function Lane({ track, name, zoom, beatsPerBar, tempo, selected, open, hint, on }: {
  track: Track; name: string; zoom: number; beatsPerBar: number; tempo: Tempo; selected: readonly string[]; open: string | null; hint?: string; on: LaneHandlers;
}) {
  return (
    <div className="tl-lane" role="group" aria-label={`Clips of ${name}`} onPointerDown={e => on.laneDown(e, track.id)}
      onDoubleClick={e => { if (e.target === e.currentTarget) on.onAdd(track.id, e.clientX); }} onContextMenu={e => on.onMenu(e, track.id)}>
      {hint && !track.clips.length && <span className="tl-hint">{hint}</span>}
      {track.clips.map(c => {
        const sel = selected.includes(c.id), audio = isAudioClip(c);
        return (
          <div key={c.id} data-clip={c.id} className={'tl-clip' + (sel ? ' sel' : '') + (c.id === open ? ' open' : '') + (audio ? ' tl-audio' : '')} tabIndex={0} role="button" aria-pressed={sel}
            aria-label={`${audio ? 'Recording' : 'Clip'} at ${barBeat(c.start, beatsPerBar)}, ${+c.length.toFixed(2)} beats${audio ? '' : `, ${c.notes.length || 'no'} notes`}${c.loop ? ', repeating' : ''}${c.lanes ? `, with ${LANE_KINDS.filter(k => c.lanes?.[k]).map(k => LANES[k].label.toLowerCase()).join(' and ')}` : ''}`}
            style={{ left: c.start * zoom, width: c.length * zoom, ...(c.loop ? { '--round': `${c.loop * zoom}px` } : {}) } as React.CSSProperties}
            onPointerDown={e => on.clipDown(e, track.id, c)} onDoubleClick={() => on.onOpen(c.id)} onContextMenu={e => { e.stopPropagation(); on.onMenu(e, track.id, c); }}>
            {audio ? <ClipWave clip={c} take={c.audio} zoom={zoom} tempo={tempo} /> : <ClipNotes clip={c} />}
            {c.loop && <span className="tl-rounds" />}
            <i className="tl-edge tl-edge-start" onPointerDown={e => on.edgeDown(e, track.id, c, 'start')} />
            <i className="tl-edge tl-edge-end" onPointerDown={e => on.edgeDown(e, track.id, c, 'end')} />
          </div>
        );
      })}
    </div>
  );
}
