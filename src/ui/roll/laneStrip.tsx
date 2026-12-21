// The strip under the notes of the piano roll, where one lane of the clip is painted: pitch bend, modulation, volume or pan.
import { useRef, useState } from 'react';
import { LANES, paintLane, strokeTo, valueAt, type LaneEvent, type LaneKind, type LanePoint, type Stroke } from '../../core/lanes';
import { playedBeats, putLane } from '../../core/notes';
import { clamp } from '../../core/params';
import type { Clip } from '../../core/song';
import { snapDown } from '../../core/timeline';
import { pressDrag } from '../tracks/pressDrag';
import type { Draft, SongEdits } from '../tracks/songEdits';
import type { RollView } from './useNotes';

/** The strip's height, and the room left above and below the highest and lowest value, in pixels. */
const HEIGHT = 92, EDGE = 8;
/** How finely a drag paints, in beats, and how near its resting value a lane is pulled to it, in pixels. */
const FINE = 1 / 16, PULL = 5;
/** How far up and down the strip reaches for pitch bend, in semitones, one after the other. */
const BENDS = [2, 12, 24];

/** The strip of one lane. clip: as it is in the song; shown: with a drag's change; from: the beat at its left edge; beats: how many it shows. */
export function LaneStrip({ kind, clip, shown, from, beats, zoom, grid, view, draft, edits }: {
  kind: LaneKind; clip: Clip; shown: Clip; from: number; beats: number; zoom: number; grid: number; view: RollView; draft: Draft; edits: SongEdits;
}) {
  const spec = LANES[kind], { rest } = spec, points = shown.lanes?.[kind], end = playedBeats(shown);
  const area = useRef<HTMLDivElement>(null), says = useRef<HTMLSpanElement>(null);
  // A wide bend is shown whole, whatever reach was chosen
  const [chosen, setReach] = useState(BENDS[0]);
  const most = kind === 'bend' ? (points ?? []).reduce((m, p) => Math.max(m, Math.abs(p[1])), 0) : 0;
  const reach = BENDS.find(b => b >= Math.max(chosen, most)) ?? BENDS[2];
  const [low, high] = kind === 'bend' ? [-reach, reach] : [spec.min, spec.max];

  const yOf = (v: number) => EDGE + (high - v) / (high - low) * (HEIGHT - 2 * EDGE);
  const xOf = (beat: number) => (beat - from) * zoom;
  const at = (e: { clientX: number; clientY: number }): LaneEvent => {
    const y = e.clientY - area.current!.getBoundingClientRect().top;
    const value = Math.abs(y - yOf(rest)) <= PULL ? rest : clamp(high - (y - EDGE) / (HEIGHT - 2 * EDGE) * (high - low), low, high);
    return { beat: clamp(view.beatAt(e.clientX), 0, end - FINE / 2), value: Math.round(value * 1000) / 1000 };
  };
  const say = (e: { clientX: number; clientY: number }) => { if (says.current) says.current.textContent = spec.text(at(e).value); };

  const paint = (stroke: Stroke) => (s: Parameters<typeof putLane>[0]) => putLane(s, clip.id, kind, paintLane(clip.lanes?.[kind], stroke, FINE, rest));
  const painted = `Painted the ${spec.label.toLowerCase()} of a clip`;
  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    let last = at(e), stroke: Stroke = new Map();
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset,
      // A click sets one step of the grid
      click: p => {
        const { beat, value } = at(p), start = Math.max(0, snapDown(clip.start + beat, grid) - clip.start);
        edits.change(paint(strokeTo(new Map(), { beat: start, value }, { beat: Math.min(start + (grid || FINE), end) - FINE / 2, value }, FINE)), painted);
      },
      move: p => {
        const next = at(p);
        stroke = strokeTo(stroke, last, next, FINE);
        last = next;
        say(p);
        draft.preview(paint(stroke));
      },
      drop: () => draft.commit(painted),
      cancel: () => draft.preview(null),
    });
  };

  const steps: LanePoint[] = [[0, valueAt(points, 0, rest)], ...(points ?? []).filter(p => p[0] > 0 && p[0] < end)];
  const line = steps.map(([beat, v], i) => `${i ? 'H' : 'M'}${xOf(beat).toFixed(1)}${i ? 'V' : ' '}${yOf(v).toFixed(1)}`).join('') + `H${xOf(end).toFixed(1)}`;
  return (
    <div className="roll-lane" role="group" aria-label={`${spec.label} of the clip`}>
      <div className="roll-lanehead">
        <b>{spec.label}</b>
        {kind === 'bend' && <button onClick={() => setReach(BENDS[(BENDS.indexOf(reach) + 1) % BENDS.length])} title="How many semitones the strip reaches up and down">±{reach}</button>}
        <button disabled={!points} onClick={() => edits.change(s => putLane(s, clip.id, kind, []), `Cleared the ${spec.label.toLowerCase()} of a clip`)} title={`Clear the ${spec.label.toLowerCase()} of this clip`}>Clear</button>
      </div>
      <div className="roll-lanearea" ref={area} style={{ height: HEIGHT }} onPointerDown={down} onPointerMove={say} onPointerLeave={() => { if (says.current) says.current.textContent = ''; }}
        title={`${spec.tip} Drag to paint it, or click for one step of the grid.`}>
        <svg width={beats * zoom} height={HEIGHT} aria-hidden="true">
          <line x1={0} x2={beats * zoom} y1={yOf(rest)} y2={yOf(rest)} />
          <path className="roll-lanefill" d={`${line}V${yOf(rest)}H${xOf(0)}z`} />
          <path className="roll-laneline" d={line} />
        </svg>
        {from < 0 && <div className="roll-out" style={{ left: 0, width: -from * zoom }} />}
        <div className="roll-out" style={{ left: xOf(end), right: 0 }} />
        <span className="roll-lanesays" ref={says} />
      </div>
    </div>
  );
}
