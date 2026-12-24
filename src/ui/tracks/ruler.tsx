// The timeline's ruler: bar numbers, where a press moves the playhead, and above them the strip for the
// stretch that loops. With it, the playhead's line.
import { useRef } from 'react';
import { barAt, barEarlier, barOf } from '../../core/bars';
import type { Transport } from '../../audio/transport';
import { loopSong, MIN_LENGTH, toggleLoop, type Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import { barStep, snapDown, snapTo, stepAt, stepEnd, type Grid } from '../../core/timeline';
import { useRaf } from '../hooks';
import { useSettings } from '../settings';
import { pressDrag } from './pressDrag';
import type { Draft, SongEdits } from './songEdits';
import { MeterMarks } from './meterMarks';
import { TempoMarks } from './tempoMarks';
import type { TimelineView } from './useClips';
import { loopToggled } from '../../core/undoLabels';

/** An element kept at the playhead. left: where beat 0 is, in pixels. */
export function AtPlayhead({ transport, zoom, left = 0, className }: { transport: Transport; zoom: number; left?: number; className: string }) {
  const el = useRef<HTMLElement>(null), at = useRef('');
  useRaf(() => {
    const to = `translateX(${(left + transport.position() * zoom).toFixed(1)}px)`;
    if (to !== at.current && el.current) el.current.style.transform = at.current = to;
  }, true);
  return <i ref={el} className={className} aria-hidden="true" />;
}

/** The ruler. song: as shown, with a drag's change; onMenu: a right click on a beat; onTempo, onMeter: a click on the mark of a tempo or of a bar length; sections, chords: their rows, if they show. */
export function Ruler({ beats, zoom, song, grid, transport, view, draft, edits, sections, chords, onMenu, onTempo, onMeter }: {
  beats: number; zoom: number; song: Song; grid: Grid;
  transport: Transport; view: TimelineView; draft: Draft; edits: SongEdits; sections?: React.ReactNode; chords?: React.ReactNode;
  onMenu(e: React.MouseEvent, beat: number): void; onTempo(x: number, y: number, beat: number): void; onMeter(x: number, y: number, beat: number): void;
}) {
  const { beatsPerBar, meters, loop } = song;
  const { beatAt, scroller, inset } = view, { punchIn } = useSettings();
  // As far apart as the shortest bars need
  const step = barStep(Math.min(beatsPerBar, ...(meters ?? []).map(m => m.beatsPerBar)) * zoom);
  const numbers = Array.from({ length: Math.ceil((barAt(song, beats - 1e-3).index + 1) / step) }, (_, i) => i * step);

  const seek = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    let last = -1;
    const go = (x: number, free: boolean) => {
      const beat = free ? Math.max(0, beatAt(x)) : snapTo(beatAt(x), grid);
      if (beat !== last) transport.seek(last = beat);
    };
    go(e.clientX, e.altKey);
    pressDrag(e, { scroller, inset, move: p => go(p.clientX, p.altKey) });
  };
  const keys = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key], at = transport.position();
    if (e.key === 'Home') transport.seek(0);
    else if (e.key === 'PageUp') transport.seek(at + barAt(song, at).length);
    else if (e.key === 'PageDown') transport.seek(barEarlier(song, at));
    else if (by) transport.seek(Math.max(0, Math.round(at) + by));
    else return;
    e.preventDefault();
  };

  /** A press on the loop strip: draws a new loop, or moves or resizes the one there. A click on it switches it on or off. */
  const loopDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const part = (e.target as HTMLElement).dataset.part, beat0 = beatAt(e.clientX);
    pressDrag(e, {
      scroller, inset,
      click: () => { if (part) edits.change(toggleLoop, loopToggled(song)); },
      move: p => {
        const g = p.altKey ? 0 : grid, by = beatAt(p.clientX) - beat0;
        let a: number, b: number;
        if (!loop || !part) {
          const first = Math.max(0, Math.min(beat0, beat0 + by)), last = Math.max(0, beat0, beat0 + by);
          [a, b] = [snapDown(first, g), stepEnd(last, g)];
        } else if (part === 'start') [a, b] = [Math.min(snapTo(loop.start + by, g), Math.max(0, loop.end - (stepAt(loop.end - 1e-3, g) || MIN_LENGTH))), loop.end];
        else if (part === 'end') [a, b] = [loop.start, Math.max(snapTo(loop.end + by, g), loop.start + (stepAt(loop.start, g) || MIN_LENGTH))];
        else { a = snapTo(loop.start + by, g); b = a + loop.end - loop.start; }
        draft.preview(s => loopSong(s, a, b));
      },
      drop: () => draft.commit(!loop || !part ? 'Drew a loop' : part === 'start' || part === 'end' ? 'Resized the loop' : 'Moved the loop'),
      cancel: () => draft.preview(null),
    });
  };

  const place = useRef<HTMLDivElement>(null), said = useRef('');
  useRaf(() => {
    const text = `Bar and beat ${barBeat(transport.position(), song)}`;
    if (text !== said.current) place.current?.setAttribute('aria-valuetext', said.current = text);
  }, true);

  return (
    <div className="tl-ruler">
      <div className="tl-corner" />
      <div className="tl-rulerlane">
        {sections}
        <div className="tl-loops" onPointerDown={loopDown} title="Drag here to choose a part of the song to play over and over">
          {loop && (
            <div className={'tl-loop' + (loop.off ? ' off' : '') + (punchIn ? ' punch' : '')} data-part="all" style={{ left: loop.start * zoom, width: (loop.end - loop.start) * zoom }}
              title={(punchIn ? 'Only this part is recorded (Punch in, in the menu beside Record). ' : '') + (loop.off ? 'The loop is off. Click to switch it on; drag to move it.' : 'The song loops here. Click to switch it off; drag it or its ends to move it.')}>
              <i data-part="start" /><i data-part="end" />
            </div>
          )}
        </div>
        {song.tempos && <TempoMarks song={song} zoom={zoom} grid={grid} view={view} draft={draft} onOpen={onTempo} />}
        {meters && <MeterMarks song={song} zoom={zoom} grid={grid} view={view} draft={draft} onOpen={onMeter} />}
        {chords}
        <div className="tl-bars" ref={place} onContextMenu={e => { e.preventDefault(); onMenu(e, Math.max(0, beatAt(e.clientX))); }} onPointerDown={seek} onKeyDown={keys} tabIndex={0} role="slider" aria-label="Playhead"
          aria-valuemin={0} aria-valuemax={beats} aria-valuenow={0} title="Click to move the playhead there. Right-click to change the tempo or the bar length, or to insert or delete bars.">
          {numbers.map(n => <span key={n} style={{ left: barOf(song, n).start * zoom }}>{n + 1}</span>)}
          <AtPlayhead transport={transport} zoom={zoom} className="tl-mark" />
        </div>
      </div>
    </div>
  );
}
