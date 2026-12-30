// The timeline's ruler: bar numbers, where a press moves the playhead, and above them the strip for the
// stretch that loops (loopStrip.tsx). With it, the playhead's line.
import { useRef } from 'react';
import { barAt, barEarlier, barOf } from '../../core/bars';
import type { Transport } from '../../audio/transport';
import type { Song } from '../../core/song';
import { barBeat } from '../../core/songTime';
import { barStep, snapTo, type Grid } from '../../core/timeline';
import { useRaf } from '../hooks';
import { LoopStrip } from './loopStrip';
import { pressDrag } from './pressDrag';
import { leaveLoop, type Draft, type SongEdits } from './songEdits';
import { KeyMarks } from './keyMarks';
import { removeKey } from '../../core/songKey';
import { clamp } from '../../core/params';
import { MeterMarks } from './meterMarks';
import { TempoMarks } from './tempoMarks';
import type { TimelineView } from './useClips';

/** An element kept at the playhead. left: where beat 0 is, in pixels. */
export function AtPlayhead({ transport, zoom, left = 0, className }: { transport: Transport; zoom: number; left?: number; className: string }) {
  const el = useRef<HTMLElement>(null), at = useRef('');
  useRaf(() => {
    const to = `translateX(${(left + transport.position() * zoom).toFixed(1)}px)`;
    if (to !== at.current && el.current) el.current.style.transform = at.current = to;
  }, true);
  return <i ref={el} className={className} aria-hidden="true" />;
}

/** The ruler. song: as shown, with a drag's change; onMenu: a right click on a beat; onTempo, onMeter, onKey: a click on the mark of a tempo, a bar length or a key; sections, chords, lyrics: their rows, if they show. */
export function Ruler({ beats, zoom, song, grid, transport, view, draft, edits, sections, chords, lyrics, onMenu, onTempo, onMeter, onKey }: {
  beats: number; zoom: number; song: Song; grid: Grid;
  transport: Transport; view: TimelineView; draft: Draft; edits: SongEdits; sections?: React.ReactNode; chords?: React.ReactNode; lyrics?: React.ReactNode;
  onMenu(e: React.MouseEvent, beat: number): void; onTempo(x: number, y: number, beat: number): void; onMeter(x: number, y: number, beat: number): void;
  onKey(x: number, y: number, beat: number): void;
}) {
  const { beatsPerBar, meters } = song;
  const { beatAt, scroller, inset } = view;
  // As far apart as the shortest bars need
  const step = barStep(Math.min(beatsPerBar, ...(meters ?? []).map(m => m.beatsPerBar)) * zoom);
  const numbers = Array.from({ length: Math.ceil((barAt(song, beats - 1e-3).index + 1) / step) }, (_, i) => i * step);

  const seek = (e: React.PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    let last = -1;
    const go = (at: number, free: boolean) => {
      // A pointer beyond the view keeps the playhead at its edge, in sight, while the view scrolls on
      const from = scroller ? scroller.getBoundingClientRect().left : 0, x = scroller ? clamp(at, from + inset, from + scroller.clientWidth) : at;
      const beat = free ? Math.max(0, beatAt(x)) : snapTo(beatAt(x), grid);
      if (beat !== last) transport.seek(last = beat);
    };
    go(e.clientX, e.altKey);
    // Only where it is let go counts: a drag may pass out of the loop and back
    const placed = () => leaveLoop(song, edits, last);
    pressDrag(e, { scroller, inset, sideways: true, move: p => go(p.clientX, p.altKey), drop: placed, click: placed });
  };
  const keys = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key], at = transport.position();
    if (e.key === 'Home') transport.seek(0);
    else if (e.key === 'PageUp') transport.seek(at + barAt(song, at).length);
    else if (e.key === 'PageDown') transport.seek(barEarlier(song, at));
    else if (by) transport.seek(Math.max(0, Math.round(at) + by));
    else return;
    leaveLoop(song, edits, transport.position());
    e.preventDefault();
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
        <LoopStrip song={song} zoom={zoom} grid={grid} view={view} draft={draft} edits={edits} />
        {song.tempos && <TempoMarks song={song} zoom={zoom} grid={grid} view={view} draft={draft} onOpen={onTempo} />}
        {meters && <MeterMarks song={song} zoom={zoom} grid={grid} view={view} draft={draft} onOpen={onMeter} />}
        {song.keys && <KeyMarks song={song} zoom={zoom} grid={grid} view={view} draft={draft} onOpen={onKey} onRemove={beat => edits.change(s => removeKey(s, beat), 'Removed a change of key')} />}
        {chords}
        {lyrics}
        <div className="tl-bars" ref={place} onContextMenu={e => { e.preventDefault(); onMenu(e, Math.max(0, beatAt(e.clientX))); }} onPointerDown={seek} onKeyDown={keys} tabIndex={0} role="slider" aria-label="Playhead"
          aria-valuemin={0} aria-valuemax={beats} aria-valuenow={0} title="Click to move the playhead there. Right-click to change the tempo, the bar length or the key, or to insert or delete bars.">
          {numbers.map(n => <span key={n} style={{ left: barOf(song, n).start * zoom }}>{n + 1}</span>)}
          <AtPlayhead transport={transport} zoom={zoom} className="tl-mark" />
        </div>
      </div>
    </div>
  );
}
