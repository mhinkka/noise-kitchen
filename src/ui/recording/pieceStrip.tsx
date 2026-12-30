// The strip under the pieces of the recording editor, where the volume or the pitch along them is painted: a drag draws the line, over as many pieces as it
// passes, and a click sets one step of the grid. It is the strip of the piano roll (roll/laneFrame.tsx); the rules are in core/clipPainting.ts. See decision 138.
import { useRef, type RefObject } from 'react';
import { isAudioClip, type AudioClip } from '../../core/audioClips';
import { clearedLine, heardSpots, lineSpots, paintedPieces, settledLine, withoutLine, type Spot } from '../../core/clipPainting';
import { semisText } from '../../core/audioTurn';
import { dbText } from '../../core/levels';
import { clamp } from '../../core/params';
import { putClip, type Song } from '../../core/song';
import { REC_LANES, type RecLane } from '../../core/recordingPieces';
import { LINES, MAX_BEND_ST, type LineKind } from '../../core/takeLines';
import { placedClips, snapDown, stepAt, type Grid } from '../../core/timeline';
import { ClearKnob, KnobOptions, type KnobLanes } from '../roll/knobStrip';
import { LANE_EDGE as EDGE, LANE_HEIGHT as HEIGHT, LaneFrame } from '../roll/laneFrame';
import { pressDrag } from '../tracks/pressDrag';
import type { Draft, SongEdits } from '../tracks/songEdits';
import type { TimelineView } from '../tracks/useClips';
import { useViewPart } from './viewPart';

/** How near the line is pulled to where it changes nothing, and to a whole semitone, in pixels, and how long a click without a grid paints, in beats. */
const PULL = 5, PULL_SEMI = 3, FREE = 1 / 4;
/** How far up and down the strip reaches for the pitch, in semitones, one after the other. */
const REACHES = [2, MAX_BEND_ST];

/** The field of a recording that each choice paints. */
const KINDS: Record<Exclude<RecLane, 'off'>, LineKind> = { volume: 'levels', pitch: 'bends' };
/** What the strip says of the two. */
const ABOUT: Record<LineKind, { label: string; text(v: number): string; tip: string }> = {
  levels: { label: 'Volume', text: v => `${dbText(v)} dB`, tip: 'Volume along the recordings, on top of the volume of each piece. Drag to paint it, or click for one step of the grid. The dashed line is as loud as recorded.' },
  bends: { label: 'Pitch', text: v => `${semisText(Math.round(v * 100) / 100)} st`, tip: 'Pitch along the recordings, in semitones, on top of Transpose. Drag to paint a slide, or click for one step of the grid. The dashed line is as high as recorded. The new sound is made when you let go. Where a recording follows the chords, the dotted line is where they take it.' },
};

/** The strip. pieces: the recordings as they are in the song; shown: with a drag's change; selected: those painted first where some overlap; reach: how far the pitch goes up and down here, in semitones; beats: how many the page shows; width: of what is in sight. */
export function PieceStrip({ lane, reach, trackId, song, pieces, shown, selected, beats, zoom, width, grid, scroller, view, draft, edits }: {
  lane: Exclude<RecLane, 'off'>; reach: number; trackId: string; song: Song; pieces: readonly AudioClip[]; shown: readonly AudioClip[]; selected: readonly string[]; beats: number; zoom: number; width: number; grid: Grid;
  scroller: RefObject<HTMLElement>; view: TimelineView; draft: Draft; edits: SongEdits;
}) {
  const area = useRef<HTMLDivElement>(null), part = useViewPart(scroller, width, zoom);
  const kind = KINDS[lane], { rest, downOf, valueOf } = LINES[kind], { label: name, text, tip } = ABOUT[kind];
  // The pitch shows only as far as the reach, around the middle
  const wide = kind === 'bends' ? MAX_BEND_ST / reach : 1, tall = HEIGHT - 2 * EDGE;
  const yOf = (down: number) => EDGE + (0.5 + (down - 0.5) * wide) * tall, restY = yOf(downOf(rest));
  const semis = kind === 'bends' && reach <= 2 ? Array.from({ length: 2 * reach + 1 }, (_, i) => i - reach).filter(Boolean) : [];
  const valueNear = (y: number) => {
    const semi = semis.find(v => Math.abs(y - yOf(downOf(v))) <= PULL_SEMI);
    return semi ?? valueOf(clamp(0.5 + (clamp((y - EDGE) / tall, 0, 1) - 0.5) / wide, 0, 1));
  };
  const at = (e: { clientX: number; clientY: number }): Spot => {
    const y = e.clientY - area.current!.getBoundingClientRect().top;
    return { beat: clamp(view.beatAt(e.clientX), 0, beats), down: Math.abs(y - restY) <= PULL ? downOf(rest) : downOf(valueNear(y)) };
  };
  /** The song with the pieces that were painted. */
  const put = (clips: readonly AudioClip[]) => {
    const changed = clips.filter((c, i) => c !== pieces[i]);
    return (s: Song) => changed.reduce((x, c) => putClip(x, trackId, c), s);
  };
  const label = `Painted the ${LINES[kind].name} of a recording`, paint = (cs: readonly AudioClip[], a: Spot, b: Spot) => paintedPieces(cs, selected, song, a, b, kind);
  const settled = (cs: readonly AudioClip[]) => cs.map((c, i) => (c === pieces[i] ? c : settledLine(c, kind)));
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    let last = at(e), now: readonly AudioClip[] = pieces;
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset,
      click: p => {
        const { beat, down } = at(p), from = grid ? snapDown(beat, grid) : beat;
        // Where a semitone is only a few pixels high, a step is a whole one
        const to = kind === 'bends' && reach > 2 ? downOf(Math.round(valueOf(down))) : down;
        edits.change(put(settled(paint(pieces, { beat: from, down: to }, { beat: from + (stepAt(from, grid) || FREE), down: to }))), label);
      },
      move: p => {
        const next = at(p);
        now = paint(now, last, next);
        last = next;
        draft.preview(put(now));
      },
      drop: () => { draft.preview(put(settled(now))); draft.commit(label); },
      cancel: () => draft.preview(null),
    });
  };
  const from = part.x0 / zoom, to = Math.min(beats, (part.x0 + part.wide) / zoom), x = (beat: number) => (beat * zoom - part.x0).toFixed(1);
  const rows = shown.filter(c => c.start < to && c.start + c.length > from).flatMap(c => lineSpots(c, song, from, to, kind).map((spots, i) => ({ key: `${c.id}-${i}`, spots })));
  // What the chords add to the pitch of pieces that follow them, which is not painted here
  const chords = kind === 'bends' ? shown.filter(c => c.audio.follow && c.start < to && c.start + c.length > from).flatMap(c => heardSpots(c, song, from, to).map((spots, i) => ({ key: `${c.id}-${i}`, spots }))) : [];
  const pathOf = (spots: readonly Spot[]) => spots.map((p, i) => `${i ? 'L' : 'M'}${x(p.beat)} ${yOf(p.down).toFixed(1)}`).join('');
  return (
    <LaneFrame label={name} about={`${name} along the recordings`} area={area} from={0} beats={beats} end={beats} zoom={zoom} part={part} onDown={down} say={e => `${name} ${text(valueOf(at(e).down))}`}
      tip={tip}>
      {rows.map(({ key, spots }) => {
        const line = pathOf(spots), [a, b] = [spots[0].beat, spots[spots.length - 1].beat];
        return (
          <g key={key}>
            <rect className="rec-lanepiece" x={x(a)} width={Math.max(1, (b - a) * zoom)} height={HEIGHT} />
            {semis.map(v => <line key={v} className="rec-lanesemi" x1={x(a)} x2={x(b)} y1={yOf(downOf(v))} y2={yOf(downOf(v))} />)}
            <line x1={x(a)} x2={x(b)} y1={restY} y2={restY} />
            <path className="roll-lanefill" d={`${line}V${kind === 'bends' ? restY : HEIGHT}H${x(a)}z`} />
            <path className="roll-laneline" d={line} />
          </g>
        );
      })}
      {chords.map(({ key, spots }) => <path key={key} className="rec-lanechords" d={pathOf(spots)} />)}
    </LaneFrame>
  );
}

/** How far the strip reaches for the pitch: as chosen, or further where more is painted. */
export const reachFor = (chosen: number, pieces: readonly AudioClip[], song: Song) =>
  (pieces.some(c => c.audio.bends?.some(p => Math.abs(p[1]) > REACHES[0] + 1e-6) || (c.audio.follow && heardSpots(c, song, c.start, c.start + c.length).some(r => r.some(p => Math.abs(LINES.bends.valueOf(p.down)) > REACHES[0] + 1e-6)))) ? REACHES[1] : chosen);

/** What the strip shows, with a button that clears it on some recordings: the selected pieces, or all if none is selected. reach: as it is now, for the pitch; wide: whether what is painted needs all of it; knobs: those of the track that move along the song, offered too; selected: whether ids are pieces selected. */
export function LaneChoice({ lane, knobs, trackId, selected, onChoose, reach, wide, onReach, ids, song, edits }: {
  lane: RecLane; knobs: KnobLanes; trackId: string; selected: boolean; onChoose(lane: RecLane): void; reach: number; wide: boolean; onReach(semis: number): void; ids: readonly string[]; song: Song; edits: SongEdits;
}) {
  const paintedOn = (kind: LineKind) => placedClips(song, ids).filter(p => isAudioClip(p.clip) && p.clip.audio[kind]);
  const knob = knobs.shown, kind = knob || lane === 'off' ? undefined : KINDS[lane], count = kind ? paintedOn(kind).length : 0;
  const cleared = (s: Song) => placedClips(s, ids).reduce((x, p) => putClip(x, p.trackId, withoutLine(p.clip, kind!)), s);
  return (
    <span className="tgroup rec-lanes">
      <label className="tl-snap" title="What to show and change under the recordings: the volume or the pitch along them, or the line of a knob that moves along the song. A dot marks what is painted, and the knobs that move there.">Lane
        <select value={knobs.value(lane)} onChange={e => { if (!knobs.choose(e.target.value)) onChoose(e.target.value as RecLane); }}>
          {REC_LANES.map(l => <option key={l} value={l}>{l === 'off' ? 'Off' : `${ABOUT[KINDS[l]].label}${paintedOn(KINDS[l]).length ? ' •' : ''}`}</option>)}
          <KnobOptions of={knobs} song={song} clipIds={ids} />
        </select>
      </label>
      {kind === 'bends' && <button disabled={wide} onClick={() => onReach(REACHES[(REACHES.indexOf(reach) + 1) % REACHES.length])} title="How many semitones the strip reaches up and down. It stays wide while more than 2 are painted, or added by the chords.">±{reach}</button>}
      {kind && <button disabled={!count} title={`Clears the ${LINES[kind].name} painted on the selected pieces, or on all if none is selected`} onClick={() => edits.change(cleared, clearedLine(kind, count))}>Clear</button>}
      {knob && <ClearKnob line={knob} song={song} trackId={trackId} clipIds={ids} what={selected ? 'the selected pieces' : 'all recordings of the track'} edits={edits} />}
    </span>
  );
}
