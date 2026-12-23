// The strip under the notes of the piano roll where their velocities are painted: a bar for each note, as tall as the note is loud.
import { useRef } from 'react';
import type { LaneEvent } from '../../core/lanes';
import { MIN_VELOCITY, playedBeats } from '../../core/notes';
import { clamp } from '../../core/params';
import type { Clip, Note } from '../../core/song';
import { notesLabel } from '../../core/undoLabels';
import { paintVelocity, startingNear, type VelocityStroke } from '../../core/velocityLane';
import { pressDrag } from '../tracks/pressDrag';
import type { Draft } from '../tracks/songEdits';
import { LANE_EDGE, LANE_HEIGHT, LaneFrame } from './laneFrame';
import type { NotesControls, RollView } from './useNotes';

/** How near a bar the pointer takes hold of it, in pixels. */
const NEAR = 9;

const yOf = (vel: number) => LANE_EDGE + (1 - vel) * (LANE_HEIGHT - 2 * LANE_EDGE);

/** The bars. clip: as it is in the song; shown: with a drag's change; from: the beat at the left edge; beats: how many are shown. */
export function VelocityStrip({ clip, shown, notes, from, beats, zoom, view, draft }: {
  clip: Clip; shown: Clip; notes: NotesControls; from: number; beats: number; zoom: number; view: RollView; draft: Draft;
}) {
  const area = useRef<HTMLDivElement>(null), { selected } = notes, bottom = LANE_HEIGHT - LANE_EDGE;
  const at = (e: { clientX: number; clientY: number }): LaneEvent => ({
    beat: view.beatAt(e.clientX), value: clamp(1 - (e.clientY - area.current!.getBoundingClientRect().top - LANE_EDGE) / (LANE_HEIGHT - 2 * LANE_EDGE), MIN_VELOCITY, 1),
  });
  const percent = (vel: number) => `${Math.round(vel * 100)}%`;

  const down = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    // With notes selected only they change, so that one note of a chord can be set by itself
    const prev = selected, among = prev.length ? prev : clip.notes;
    let last = at(e), stroke: VelocityStroke = new Map();
    const paint = (p: { clientX: number; clientY: number }) => {
      const next = at(p);
      stroke = paintVelocity(stroke, among, last, next, NEAR / zoom);
      last = next;
      if (!stroke.size) return;
      const changed = new Map<Note, Note>([...stroke].map(([n, vel]) => [n, { ...n, vel }]));
      notes.preview([...changed.keys()], [...changed.values()], prev.map(n => changed.get(n) ?? n));
    };
    const done = () => { if (stroke.size) { notes.rememberVel(last.value); draft.commit(notesLabel('Changed the velocity of', stroke.size)); } };
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset,
      click: p => { paint(p); done(); },
      // The bar under the press counts too, however far the first move goes
      start: () => paint(e),
      move: paint,
      drop: done,
      cancel: () => { draft.preview(null); notes.select(prev); },
    });
  };

  return (
    <LaneFrame label="Velocity" about="Velocity of the notes" area={area} from={from} beats={beats} end={playedBeats(shown)} zoom={zoom} onDown={down}
      say={e => { const { beat, value } = at(e), here = startingNear(shown.notes, beat, NEAR / zoom); return (here.length === 1 ? `${percent(here[0].vel)} → ` : '') + percent(value); }}
      tip="How hard each note is played. Drag a bar, or across several to draw their heights. While notes are selected, only those change.">
      <line x1={0} x2={beats * zoom} y1={yOf(0.5)} y2={yOf(0.5)} />
      {shown.notes.map((n, i) => (
        <g key={i} className={'roll-velbar' + (selected.includes(n) ? ' sel' : '')} transform={`translate(${((n.start - from) * zoom).toFixed(1)} 0)`}>
          <path d={`M1.5 ${bottom}V${yOf(n.vel).toFixed(1)}`} /><circle cx={1.5} cy={yOf(n.vel).toFixed(1)} r={3.5} />
        </g>
      ))}
    </LaneFrame>
  );
}
