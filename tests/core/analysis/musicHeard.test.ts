// Hearing the tempo, the bars, the key and the chords of music, with sounds made here.
import { describe, expect, it } from 'vitest';
import { beatsOf } from '../../../src/core/analysis/beats';
import { musicCourse, type MusicCourse } from '../../../src/core/analysis/course';
import { countedAs, heardIn } from '../../../src/core/analysis/musicHeard';
import { CHORDS, type Chord } from '../../../src/core/chords';
import { paceOf } from '../../../src/core/audioTime';
import { heardChords, whyNotHeard, withHeard } from '../../../src/core/heardSong';
import { beatsIn, secondsBetween } from '../../../src/core/songTime';
import { makeClip, putClip, songFromPatch, type Clip, type Song } from '../../../src/core/song';
import { barAt } from '../../../src/core/bars';
import { firstSound } from '../../../src/core/takeRounds';

const RATE = 11025, hz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

/** A band: a chord and its bass on the first beat of each bar, which sound for all of it, and a click on every beat. at: when a beat is, in seconds. */
function band(chords: readonly Chord[], perBar: number, at: (beat: number) => number): Float32Array {
  const x = new Float32Array(Math.ceil(at(chords.length * perBar) * RATE));
  const add = (from: number, to: number, f: (secs: number) => number) => { const a = Math.round(from * RATE); for (let i = a; i < Math.min(x.length, to * RATE); i++) x[i] += f((i - a) / RATE); };
  chords.forEach((c, bar) => {
    const from = at(bar * perBar), to = at((bar + 1) * perBar);
    for (const [pitch, loud] of [[36 + c.root, 0.25], ...CHORDS[c.kind].notes.map(n => [60 + c.root + n, 0.1])]) {
      for (let h = 1; h < 5; h++) add(from, to, t => (loud / h) * Math.sin(2 * Math.PI * hz(pitch) * h * t) * Math.min(1, t * 200) * Math.exp(-t));
    }
    for (let b = 0; b < perBar; b++) add(at(bar * perBar + b), at(bar * perBar + b) + 0.03, t => 0.3 * Math.sin(i7(t)) * Math.exp(-t * 150));
  });
  return x;
}
const i7 = (t: number) => t * t * 9e7 + t * 2e4;
const G: Chord = { root: 7, kind: 'maj' }, Em: Chord = { root: 4, kind: 'min' }, C: Chord = { root: 0, kind: 'maj' }, D: Chord = { root: 2, kind: 'maj' };
const four = [G, Em, C, D, G, Em, C, D];
const hear = (x: Float32Array) => heardIn(musicCourse(x, RATE));
const even = hear(band(four, 4, b => 0.4 + b * 0.5));
/** A song of one recording, from a beat on. */
const withTake = (secs: number, start: number, more: Partial<Clip> = {}, before: Partial<Song> = {}): Song => {
  const s = { ...songFromPatch({ modules: [], cables: [] }), bpm: 100, ...before }, clip = { ...makeClip(start, beatsIn(s, start, secs), []), id: 'take', kind: 'audio', audio: { sample: 'smp-a', at: 0, secs }, ...more } as Clip;
  return putClip(s, s.tracks[0].id, clip);
};
const take = (s: Song) => s.tracks[0].clips.find(c => c.id === 'take')!;
/** When a beat of the song sounds in the recording, in seconds. */
const heardAt = (s: Song, beat: number) => { const { start, audio } = take(s), first = firstSound(s, start, audio!); return secondsBetween(paceOf(s, audio!, first), first, beat); };

describe('hearing music', () => {
  it('finds the tempo, the bars, the key and the chords', () => {
    const [{ beat, harmony }] = even.ways;
    expect(beat.bpm).toBeCloseTo(120, 0);
    expect(beat.perBar).toBe(4);
    expect(beat.at[beat.first]).toBeCloseTo(0.4, 1);
    expect(harmony.keys[0].key).toEqual({ root: 7, scale: 'major' });
    expect(heardChords(even.ways[0], { key: harmony.keys[0].key })).toBe('G | Em | C | D | G | Em | C | D');
    expect(even.ways.map(w => Math.round(w.beat.bpm))).toEqual(expect.arrayContaining([60, 240]));
  });
  it('goes by the backbeat where the chords change half a beat before the bar', () => {
    const BEAT = 0.6, x = new Float32Array(32 * BEAT * RATE);
    const add = (at: number, secs: number, f: (t: number) => number) => { const a = Math.round(at * RATE); for (let i = 0; i < secs * RATE && a + i < x.length; i++) x[a + i] += f(i / RATE); };
    for (let bar = 0; bar < 8; bar++) {
      const c = four[bar], from = Math.max(0, (bar * 4 - 0.5) * BEAT);
      for (const n of CHORDS[c.kind].notes) add(from, 4 * BEAT, t => 0.08 * Math.sin(2 * Math.PI * hz(60 + c.root + n) * t) * Math.min(1, t * 20));
      for (const b of [0, 2]) add((bar * 4 + b) * BEAT, 0.2, t => 0.6 * Math.sin(2 * Math.PI * (55 * t + 2 * (1 - Math.exp(-t * 45)))) * Math.exp(-t * 16));
      for (const b of [1, 3]) add((bar * 4 + b) * BEAT, 0.15, t => 0.4 * Math.sin(i7(t)) * Math.exp(-t * 25));
    }
    const [{ beat }] = hear(x).ways, off = (beat.at[beat.first] / BEAT) % 2;
    expect(Math.min(off, 2 - off)).toBeLessThan(0.1);
  });
  it('counts it another way when asked', () => {
    const [w] = even.ways, half = countedAs(even.course, w, { halves: 1 }), three = countedAs(even.course, w, { perBar: 3 });
    expect(half.beat.at[half.beat.first] - w.beat.at[w.beat.first]).toBeCloseTo(0.25, 1);
    expect(countedAs(even.course, w, { halves: 8 }).beat.first).toBe(w.beat.first);
    expect(three.beat.perBar).toBe(3);
  });
  /** What starts when, without a sound: swelling notes, wide seconds long, at some moments, with chance beside them. */
  const starts = (at: readonly number[], secs: number, wide: number, chance: number): MusicCourse => {
    const hop = 0.0116, row = new Float32Array(Math.round(secs / hop));
    let seed = 7;
    for (let i = 0; i < row.length; i++) { seed = (seed * 48271) % 2147483647; row[i] = 0.01 + (chance * seed) / 2147483647; }
    for (const t of at) for (let i = Math.max(0, Math.round((t - 3 * wide) / hop)); i < Math.min(row.length, (t + 3 * wide) / hop); i++) row[i] += Math.exp(-0.5 * ((i * hop - t) / wide) ** 2);
    return { hop, secs, starts: row, lows: row } as MusicCourse;
  };
  const beats = (n: number, more: (i: number) => number = () => 0) => Array.from({ length: n }, (_, i) => 0.3 + i * 0.75 + more(i));
  it('keeps to an even beat where soft notes only seem to come late, and follows one that moves', () => {
    const [even] = beatsOf(starts(beats(120, i => (i > 40 && i < 56 ? 0.09 : 0)), 90, 0.05, 0.1)).found;
    expect(even.drift).toBe(0);
    expect(even.bpm).toBeCloseTo(80, 1);
    expect(beatsOf(starts(beats(120, i => 0.25 * Math.sin(i / 9)), 90, 0.05, 0.1)).found[0].drift).toBeGreaterThan(0.045);
  });
  it('counts the slower of a tempo and its double where both fit', () => {
    const { found, sure } = beatsOf(starts([...beats(120), ...beats(119, () => 0.375).filter((_, i) => i % 8 !== 7)], 90, 0.03, 0.1));
    expect(found.map(p => Math.round(p.bpm)).slice(0, 2)).toEqual([80, 160]);
    expect(sure).toBe(false);
  });
  it('takes a weak beat for one in a long recording, and chance for none', () => {
    expect(Math.round(beatsOf(starts(beats(240), 180, 0.03, 9)).found[0]?.bpm)).toBe(80);
    expect(beatsOf(starts([], 180, 0.03, 9)).found).toEqual([]);
  });
  it('hears nothing where nothing repeats', () => {
    expect(hear(new Float32Array(RATE * 5)).ways).toEqual([]);
    expect(hear(new Float32Array(RATE)).ways).toEqual([]);
  });
});

describe('a song made to fit a recording', () => {
  const [way] = even.ways, wish = { way, key: way.harmony.keys[0].key, chords: true };
  it('gets the tempo, the key and the chords, with the recording on the bars', () => {
    const { song, bar, changes } = withHeard(withTake(16.4, 0), 'take', wish)!;
    expect([song.bpm, song.beatsPerBar, song.key, changes]).toEqual([120, 4, { root: 7, scale: 'major' }, 0]);
    // What comes before the first bar is more than a trifle, so it keeps a bar for itself
    expect(bar).toBe(4);
    expect(heardAt(song, 4)).toBeCloseTo(0.4, 1);
    expect(take(song).audio!.bpm).toBe(120);
    expect(song.chords!.slice(0, 3).map(c => [c.beat, c.root])).toEqual([[4, 7], [8, 4], [12, 0]]);
    expect(take(song).length).toBeCloseTo(32.8, 1);
  });
  it('leaves what is around the recording as it was', () => {
    const later = makeClip(80, 4, []), s = withTake(16.4, 8, {}, { key: { root: 0, scale: 'major' }, beatsPerBar: 4 }), before = putClip(s, s.tracks[0].id, later);
    const { song } = withHeard(before, 'take', wish)!, tempos = song.tempos!;
    expect(song.bpm).toBe(100);
    expect(tempos.map(t => t.bpm)).toEqual([120, 100]);
    expect(tempos[0].beat).toBe(8);
    // Alone, it gives its tempo to the bars before it too
    expect(withHeard(s, 'take', wish)!.song).toMatchObject({ bpm: 120, key: { root: 7 } });
    expect(withHeard(s, 'take', wish)!.song).not.toHaveProperty('tempos');
    expect(barAt(song, tempos[1].beat).start).toBe(tempos[1].beat);
    expect(song.keys!.map(k => k.root)).toEqual([7, 0]);
    expect(song.chords!.at(-1)!.kind).toBe('none');
  });
  it('follows a tempo that changes, bar by bar', () => {
    const at = (b: number) => 0.2 + b * 0.55 - b * b * 0.0005, x = band([...four, ...four], 4, at), [way] = hear(x).ways, secs = x.length / RATE;
    const { song, bar, changes } = withHeard(withTake(secs, 0), 'take', { way, chords: false })!;
    expect(changes).toBeGreaterThan(1);
    expect(song.chords).toBeUndefined();
    const lead = Math.round((way.beat.at[way.beat.first] - 0.2) / 0.54);
    for (const b of [0, 16, 32, 44]) expect(heardAt(song, bar + b)).toBeCloseTo(at(b + lead), 1);
    expect(take(song).audio!.bpm).toBeUndefined();
  });
  it('keeps to the part a clip plays, moves the harmony of a transposed one, and says where it cannot be', () => {
    const cut = { audio: { sample: 'smp-a', at: -5, secs: 16.4 } }, s = withTake(16.4, 4, { ...cut, length: 10 }), { song } = withHeard(s, 'take', wish)!;
    // 3 seconds in, and 6 long
    expect(heardAt(song, take(song).start)).toBeCloseTo(3, 1);
    expect(secondsBetween(song, take(song).start, take(song).start + take(song).length)).toBeCloseTo(6, 1);
    const up = withHeard(withTake(16.4, 0, { audio: { sample: 'smp-a', at: 0, secs: 16.4, semis: 2 } }), 'take', wish)!.song;
    expect(up.chords![0].root).toBe(9);
    expect(whyNotHeard(take(withTake(9, 0, { loop: 4 })))).toContain('repeats');
    expect(withHeard(withTake(9, 0, { loop: 4 }), 'take', wish)).toBeUndefined();
  });
});
