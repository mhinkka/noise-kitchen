// One track's lane on the timeline, with its clips: notes as little bars or the waves of their samples, recordings as waveforms.
import { useMemo } from 'react';
import { LANE_KINDS, LANES } from '../../core/lanes';
import type { Clip, Track } from '../../core/song';
import type { Harmony } from '../../core/chordFollow';
import { followText, followWay } from '../../core/followClips';
import { harmonyOf } from '../../core/songPlayback';
import { isAudioClip } from '../../core/audioClips';
import type { Bars } from '../../core/bars';
import { barBeat, type Tempo } from '../../core/songTime';
import { semisText } from '../../core/audioTurn';
import { choiceCount, choiceNow } from '../../core/takeChoices';
import { ClipEdges } from './clipEdges';
import { ClipFades, type FadeHandlers } from './clipFades';
import { ClipNotes, useNoteSound } from './clipNotes';
import { ClipWave } from './clipWave';
import { FitMark } from './fitMenu';
import { isLive } from './liveClips';
import { FollowMark } from './followMark';
import { RoundBadge } from './roundsMenu';

/** What a lane's clips do when pressed (see useClips). */
export interface LaneHandlers extends FadeHandlers {
  laneDown(e: React.PointerEvent, trackId: string): void;
  clipDown(e: React.PointerEvent, trackId: string, clip: Clip): void;
  edgeDown(e: React.PointerEvent, trackId: string, clip: Clip, edge: 'start' | 'end', stretch: boolean): void;
  /** A double click on an empty place, at screen x. */
  onAdd(trackId: string, x: number): void;
  /** A double click on a clip. */
  onOpen(clipId: string): void;
  /** A click on the take of a clip, to choose another: the menu goes to a point of the screen. */
  onRounds(x: number, y: number, clipId: string): void;
  /** A right click, on a clip or an empty place. */
  onMenu(e: React.MouseEvent, trackId: string, clip?: Clip): void;
}

/** A track's lane. harmony: the song's chords and keys, which clips may follow; links: the links of the selected clips, whose others are marked; open: the clip whose notes are shown; red: the clips recorded into now; hint: shown while it is empty. */
export function Lane({ track, red, harmony: song, name, zoom, bars, tempo, selected, links, open, hint, on, children }: {
  track: Track; harmony: Harmony; name: string; zoom: number; bars: Bars; tempo: Tempo; selected: readonly string[]; links: readonly string[]; open: string | null; red?: ReadonlySet<string>; hint?: string; on: LaneHandlers;
  /** What is drawn under its clips. */
  children?: React.ReactNode;
}) {
  const harmony = useMemo(() => harmonyOf(song, track), [song, track]), sound = useNoteSound(track.instrument);
  return (
    <div className="tl-lane" role="group" aria-label={`Clips of ${name}`} onPointerDown={e => on.laneDown(e, track.id)}
      onDoubleClick={e => { if (e.target === e.currentTarget) on.onAdd(track.id, e.clientX); }} onContextMenu={e => on.onMenu(e, track.id)}>
      {children}
      {hint && !track.clips.length && <span className="tl-hint">{hint}</span>}
      {track.clips.map(c => {
        const sel = selected.includes(c.id), audio = isAudioClip(c);
        return (
          <div key={c.id} data-clip={c.id} className={'tl-clip' + (sel ? ' sel' : '') + (c.id === open ? ' open' : '') + (audio ? ' tl-audio' : '') + (!sel && c.link && links.includes(c.link) ? ' tl-mate' : '') + (red?.has(c.id) ? ' tl-rec' : '') + (isLive(c.id) ? ' tl-live' : '')} tabIndex={0} role="button" aria-pressed={sel}
            aria-label={`${audio ? 'Recording' : 'Clip'} at ${barBeat(c.start, bars)}, ${+c.length.toFixed(2)} beats${audio ? '' : `, ${c.notes.length || 'no'} notes`}${c.loop ? ', repeating' : ''}${c.link ? ', linked' : ''}${c.audio?.bpm ? ', fitted to the tempo' : ''}${c.audio?.semis ? `, transposed by ${semisText(c.audio.semis)} semitones` : ''}${c.audio?.back ? ', backwards' : ''}${followWay(c) ? `, ${followText(followWay(c)!)}` : ''}${c.lanes ? `, with ${LANE_KINDS.filter(k => c.lanes?.[k]).map(k => LANES[k].label.toLowerCase()).join(' and ')}` : ''}`}
            style={{ left: c.start * zoom, width: c.length * zoom, ...(c.loop ? { '--round': `${c.loop * zoom}px` } : {}) } as React.CSSProperties}
            onPointerDown={e => on.clipDown(e, track.id, c)} onDoubleClick={() => on.onOpen(c.id)} onContextMenu={e => { e.stopPropagation(); on.onMenu(e, track.id, c); }}>
            {audio ? <ClipWave clip={c} take={c.audio} zoom={zoom} tempo={tempo} /> : <ClipNotes clip={c} harmony={c.follow && harmony} sound={sound} zoom={zoom} tempo={tempo} />}
            <FollowMark clip={c} />
            {c.link && <i className="tl-link" aria-hidden="true" data-tip-title="Linked" data-tip="This clip and those linked to it stay the same: change one, and the others change too. Select it to see them, and right-click it to unlink it.">⧉</i>}
            {c.loop && <span className="tl-rounds" />}
            <ClipEdges clip={c} width={c.length * zoom} onDown={(e, edge, stretch) => on.edgeDown(e, track.id, c, edge, stretch)} />
            {audio && choiceCount(c.audio) > 1 && <RoundBadge now={choiceNow(c.audio)} count={choiceCount(c.audio)} onOpen={(x, y) => on.onRounds(x, y, c.id)} />}
            {audio && <FitMark take={c.audio} />}
            {audio && <ClipFades clip={c} trackId={track.id} tempo={tempo} selected={sel} on={on} />}
          </div>
        );
      })}
    </div>
  );
}
