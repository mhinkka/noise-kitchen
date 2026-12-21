// The song's tempo changes on the ruler: a mark for each, which can be dragged, and the little menu that asks for its number.
import { useEffect, useRef } from 'react';
import { MAX_BPM, MIN_BPM, type Song } from '../../core/song';
import { barBeat, tempoAt } from '../../core/songTime';
import { moveTempo, putTempo, removeTempo } from '../../core/tempo';
import { snapTo } from '../../core/timeline';
import { ModuleMenu } from '../moduleMenu';
import { pressDrag } from './pressDrag';
import type { Draft, SongEdits } from './songEdits';
import type { TimelineView } from './useClips';

/** The narrowest a mark may be and still show its number, in pixels. */
const ROOM = 26;
const round = (bpm: number) => Math.round(bpm * 10) / 10;

/** The marks, from the tempo the song starts at on. onOpen: asks for the number of the one at a beat, at a place on the screen. */
export function TempoMarks({ song, zoom, grid, view, draft, onOpen }: {
  song: Song; zoom: number; grid: number; view: TimelineView; draft: Draft; onOpen(x: number, y: number, beat: number): void;
}) {
  const marks = [{ beat: 0, bpm: song.bpm }, ...(song.tempos ?? [])];
  const down = (e: React.PointerEvent, beat: number) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const { left, bottom } = e.currentTarget.getBoundingClientRect(), from = view.beatAt(e.clientX);
    pressDrag(e, {
      scroller: view.scroller, inset: view.inset,
      click: () => onOpen(left, bottom, beat),
      move: p => {
        const to = snapTo(beat + view.beatAt(p.clientX) - from, p.altKey ? 0 : grid);
        draft.preview(s => moveTempo(s, beat, to));
      },
      drop: () => draft.commit('Moved a tempo change'),
      cancel: () => draft.preview(null),
    });
  };
  return (
    <div className="tl-tempos">
      {marks.map(({ beat, bpm }, i) => {
        const width = ((marks[i + 1]?.beat ?? Infinity) - beat) * zoom, wide = width >= ROOM;
        return (
          <button key={i} className="tl-tempo" data-first={beat === 0 || undefined} style={{ left: beat * zoom, ...(Number.isFinite(width) ? { maxWidth: Math.max(4, width) } : {}) }}
            aria-label={`Tempo ${round(bpm)} from ${barBeat(beat, song.beatsPerBar)}`}
            title={`${round(bpm)} beats per minute from here on. Click to change it${beat ? '; drag to move it' : ''}.`}
            onPointerDown={e => down(e, beat)} onContextMenu={e => { e.preventDefault(); onOpen(e.clientX, e.clientY, beat); }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const b = e.currentTarget.getBoundingClientRect(); onOpen(b.left, b.bottom, beat); } }}>
            {wide && Math.round(bpm)}
          </button>
        );
      })}
    </div>
  );
}

/** Asks for the tempo from a beat on. Enter makes the change; Esc or a press outside leaves the song as it is. */
export function TempoMenu({ x, y, beat, song, edits, onClose }: { x: number; y: number; beat: number; song: Song; edits: SongEdits; onClose(): void }) {
  const field = useRef<HTMLInputElement>(null);
  const there = song.tempos?.some(t => t.beat === beat);
  useEffect(() => {
    // After the menu, which gives the keyboard to its first entry
    const t = requestAnimationFrame(() => { field.current?.focus(); field.current?.select(); });
    return () => cancelAnimationFrame(t);
  }, []);
  const apply = () => {
    const v = Number(field.current?.value);
    if (field.current?.value && Number.isFinite(v)) edits.change(s => putTempo(s, beat, v), `Set the tempo to ${round(v)}`);
  };
  return (
    <ModuleMenu x={x} y={y} title={beat ? `Tempo from ${barBeat(beat, song.beatsPerBar)} on` : 'Tempo at the start'} onClose={onClose}
      onPick={act => { if (act === 'remove') edits.change(s => removeTempo(s, beat), 'Removed a tempo change'); else apply(); }}
      items={[{ act: 'set', label: 'Set this tempo', keys: 'Enter' }, ...(there ? [{ act: 'remove', label: 'Remove this change', sep: true }] : [])]}>
      <label className="tl-tempofield">
        <input ref={field} type="number" min={MIN_BPM} max={MAX_BPM} step={1} defaultValue={round(tempoAt(song, beat))} aria-label="Beats per minute"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply(); onClose(); } }} />
        beats per minute
      </label>
    </ModuleMenu>
  );
}
