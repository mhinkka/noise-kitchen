// The song's tempo changes on the ruler: a mark for each, which can be dragged, and the little menu that asks for its number.
import { useEffect, useRef } from 'react';
import { MAX_BPM, MIN_BPM, type Song } from '../../core/song';
import { barBeat, tempoAt } from '../../core/songTime';
import { moveTempo, putTempo, removeTempo } from '../../core/tempo';
import { ModuleMenu } from '../moduleMenu';
import { RulerMarks, type StripView } from './rulerMarks';
import type { SongEdits } from './songEdits';

const round = (bpm: number) => Math.round(bpm * 10) / 10;

/** The marks, from the tempo the song starts at on. onOpen: asks for the number of the one at a beat, at a place on the screen. */
export function TempoMarks({ song, onOpen, ...strip }: StripView & { song: Song; onOpen(x: number, y: number, beat: number): void }) {
  return (
    <div className="tl-tempos">
      <RulerMarks {...strip} className="tl-tempo" move={moveTempo} moved="Moved a tempo change" onOpen={onOpen}
        marks={[{ beat: 0, bpm: song.bpm }, ...(song.tempos ?? [])].map(({ beat, bpm }) => ({
          beat, text: String(Math.round(bpm)), fixed: beat === 0, name: `Tempo ${round(bpm)} from ${barBeat(beat, song.beatsPerBar)}`,
          tip: `${round(bpm)} beats per minute from here on. Click to change it${beat ? '; drag to move it' : ''}.`,
        }))} />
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
