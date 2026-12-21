// Tempo changes on the timeline: adding, moving, removing and setting them, and what is kept of a saved song's.
import { describe, expect, it } from 'vitest';
import { sanitizeSong, songFromPatch, type Song } from '../../src/core/song';
import { moveTempo, putTempo, removeTempo, setTempoAt, tempoText } from '../../src/core/tempo';
import { voicePatch } from '../fixtures';

const song = (tempos?: Song['tempos']): Song => ({ ...songFromPatch(voicePatch()), bpm: 100, ...(tempos ? { tempos } : {}) });
const of = (s: Song) => [s.bpm, ...(s.tempos ?? []).map(t => `${t.beat}:${t.bpm}`)];

describe('tempo changes', () => {
  it('are added in order, at the tempo that holds there unless told, and replace one on the same beat', () => {
    const s = putTempo(putTempo(song(), 8, 140), 4);
    expect(of(s)).toEqual([100, '4:100', '8:140']);
    expect(of(putTempo(s, 8, 9999))).toEqual([100, '4:100', '8:300']);
    expect(of(putTempo(s, 0, 90))).toEqual([90, '4:100', '8:140']);
  });

  it('move, and go', () => {
    const s = song([{ beat: 4, bpm: 80 }, { beat: 8, bpm: 140 }]);
    expect(of(moveTempo(s, 4, 12))).toEqual([100, '8:140', '12:80']);
    expect(of(moveTempo(s, 4, 8))).toEqual([100, '8:80']);
    expect(moveTempo(s, 4, 0)).toBe(s);
    expect(removeTempo(s, 5)).toBe(s);
    expect(removeTempo(removeTempo(s, 4), 8)).not.toHaveProperty('tempos');
  });

  it('take the number typed for the stretch the playhead is in', () => {
    const s = song([{ beat: 4, bpm: 80 }]);
    expect(of(setTempoAt(s, 3.9, 120))).toEqual([120, '4:80']);
    expect(of(setTempoAt(s, 4, 120))).toEqual([100, '4:120']);
    expect([tempoText(song()), tempoText(s)]).toEqual(['100 bpm', '80–100 bpm']);
  });

  it('are kept with a saved song, in order, without the broken and the useless', () => {
    const saved = { ...song(), beatsPerBar: 3.5, tempos: [{ beat: 8, bpm: 90 }, { beat: 4, bpm: 100 }, { beat: -1, bpm: 50 }, { beat: 6, bpm: 'x' }, null, { beat: 9, bpm: 1 }] };
    const s = sanitizeSong(JSON.parse(JSON.stringify(saved)))!;
    expect(of(s)).toEqual([100, '8:90', '9:30']);
    expect(s.beatsPerBar).toBe(3.5);
    expect(sanitizeSong({ ...song(), tempos: 'no' })).not.toHaveProperty('tempos');
  });
});
