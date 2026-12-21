// Tempo changes: what the timeline and the tempo field do to them. core/songTime.ts holds how they turn beats into time.
import { clamp } from './params';
import { MAX_BPM, MIN_BPM, setTempo, type Song, type TempoChange } from './song';
import { tempoAt } from './songTime';

/** The song with other tempo changes; without any, the field is left out, as in songs that never had one. */
function withChanges({ tempos: _old, ...s }: Song, tempos: readonly TempoChange[]): Song {
  return tempos.length ? { ...s, tempos: [...tempos].sort((a, b) => a.beat - b.beat) } : s;
}

/**
 * The song with a tempo change at a beat, in place of one that is there already. bpm: the tempo from there on, or else the one
 * that holds there now. On the first beat it is the song's own tempo that changes.
 */
export function putTempo(s: Song, beat: number, bpm = tempoAt(s, beat)): Song {
  const next = clamp(bpm, MIN_BPM, MAX_BPM);
  return beat <= 0 ? setTempo(s, next) : withChanges(s, [...(s.tempos ?? []).filter(t => t.beat !== beat), { beat, bpm: next }]);
}

/** The song without the tempo change at a beat: the tempo before it goes on. */
export const removeTempo = (s: Song, beat: number): Song =>
  (s.tempos?.some(t => t.beat === beat) ? withChanges(s, s.tempos.filter(t => t.beat !== beat)) : s);

/** The song with a tempo change moved to another beat, where it takes the place of one that is there. */
export function moveTempo(s: Song, from: number, to: number): Song {
  const t = s.tempos?.find(x => x.beat === from);
  return !t || to <= 0 || to === from ? s : putTempo(removeTempo(s, from), to, t.bpm);
}

/** The song with another tempo where it is now: that of the last change before the beat, or its own. */
export function setTempoAt(s: Song, beat: number, bpm: number): Song {
  const last = s.tempos?.filter(t => t.beat <= beat).pop();
  return putTempo(s, last?.beat ?? 0, bpm);
}

/** The song's tempo in words: one, or the slowest and the fastest. */
export function tempoText(s: Pick<Song, 'bpm' | 'tempos'>): string {
  const all = [s.bpm, ...(s.tempos ?? []).map(t => t.bpm)].map(Math.round), low = Math.min(...all), high = Math.max(...all);
  return `${low === high ? low : `${low}–${high}`} bpm`;
}
