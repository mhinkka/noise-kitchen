// The notes of a clip as the timeline shows them: little bars, or the waves of the samples a MULTI plays for them.
import { memo, useMemo, useSyncExternalStore } from 'react';
import type { Harmony } from '../../core/chordFollow';
import { columnsPath, noteColumns, noteSoundOf, playsPitches, samplesPlayed, type NoteSound } from '../../core/noteWave';
import type { Clip } from '../../core/song';
import { notesStarting } from '../../core/songPlayback';
import type { Tempo } from '../../core/songTime';
import type { Patch } from '../../core/types';
import { takePeaks } from './takePeaks';

/** Most rounds of a repeating clip whose notes are drawn. */
const MAX_ROUNDS = 64;
/** The most columns the waves of a clip are drawn in: more would slow the page down where a long clip is zoomed in on. */
const MAX_COLUMNS = 12000;

/** The MULTI that plays an instrument's notes, if one does. It stays the same object while nothing changes that the waves show, so that turning other knobs draws nothing again. */
export function useNoteSound(instrument: Patch): NoteSound | undefined {
  const now = useMemo(() => noteSoundOf(instrument), [instrument]), { multi, pitch = 0, rel = 0, several = false, vel = false } = now ?? {};
  return useMemo(() => multi && { multi, pitch, rel, several, vel }, [multi, pitch, rel, several, vel]);
}

/** A clip's notes as little bars, highest on top, or as waves where that is chosen and a MULTI plays them (sound). harmony: what it follows, if it does; zoom: pixels to the beat; tempo: the song's. */
export const ClipNotes = memo(function ClipNotes({ clip, harmony, sound: played, zoom, tempo }: { clip: Clip; harmony?: Harmony; sound?: NoteSound; zoom: number; tempo: Tempo }) {
  const sound = clip.waves ? played : undefined;
  const notes = useMemo(() => {
    const { start } = clip, length = clip.loop ? Math.min(clip.length, clip.loop * MAX_ROUNDS) : clip.length;
    return notesStarting([clip], start, start + length, harmony);
  }, [clip, harmony]);
  const samples = useMemo(() => (sound ? samplesPlayed(sound, notes) : []), [sound, notes]);
  // Which of them are there: asking gets the others
  const ready = useSyncExternalStore(takePeaks.subscribe, () => samples.map(id => Number(typeof takePeaks.get(id) !== 'string')).join(''));
  const wave = useMemo(() => {
    if (!sound || !ready.includes('1')) return null;
    const columns = Math.max(1, Math.min(MAX_COLUMNS, Math.round(clip.length * zoom)));
    const outlineOf = (id: string) => { const p = takePeaks.get(id); return typeof p === 'string' ? undefined : p; };
    const d = columnsPath(noteColumns(sound, notes, outlineOf, tempo, clip.start, columns, columns / clip.length));
    return d ? { d, columns } : null;
  }, [sound, ready, clip, notes, zoom, tempo]);
  // The bars tell the melody, which waves do not; for drums and slices, with a sound to each key, they would only be in the way
  const bars = useMemo(() => !wave || !sound || playsPitches(sound, notes), [wave, sound, notes]);
  const shape = useMemo(() => {
    if (!notes.length || !bars) return null;
    const pitches = notes.map(n => n.pitch), top = Math.max(...pitches, Math.min(...pitches) + 11), rows = top - Math.min(...pitches) + 1;
    return { rows, d: notes.map(n => `M${n.start - clip.start} ${top - n.pitch}h${n.end - n.start}v.8H${n.start - clip.start}z`).join('') };
  }, [clip, notes, bars]);
  return <>
    {shape && <svg className={'tl-notes' + (wave ? ' tl-under' : '')} viewBox={`0 0 ${clip.length} ${shape.rows}`} preserveAspectRatio="none" aria-hidden="true"><path d={shape.d} /></svg>}
    {wave && <svg className="tl-wave" viewBox={`0 -100 ${wave.columns} 200`} preserveAspectRatio="none" aria-hidden="true"><path d={wave.d} /></svg>}
  </>;
});
