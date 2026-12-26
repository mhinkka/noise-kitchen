// Putting recordings in tune: which notes are bent and where to, and that a tune hummed out of tune comes out right.
import { describe, expect, it } from 'vitest';
import { melodyOf, type Melody } from '../../src/core/analysis/melody';
import type { AudioClip, AudioTake } from '../../src/core/audioClips';
import { splitClips } from '../../src/core/clipCut';
import { makeTake } from '../../src/core/madeTake';
import { putClip, songFromPatch, type Song } from '../../src/core/song';
import { evenMap } from '../../src/core/stretch';
import { lineValue, type TakeLine } from '../../src/core/takeLines';
import { tuneChoices, tuned, type TuneHow } from '../../src/core/takeTuning';
import { voicePatch } from '../fixtures';
import { hummed, type Tune } from './analysis/sounds';

const clip = (start: number, length: number, audio: Partial<AudioTake> = {}): AudioClip => ({ id: 'c', kind: 'audio', start, length, notes: [], audio: { sample: 'smp-a', at: 0, secs: 10, ...audio } });
/** At 60 bpm a beat is a second. */
const songOf = (c: AudioClip, more: Partial<Song> = {}): Song => { const s = { ...songFromPatch(voicePatch()), bpm: 60, ...more }; return putClip(s, s.tracks[0].id, c); };
/** Notes sung at some pitches, each for 0.9 s from a second on. */
const sung = (...pitches: number[]): Melody => ({ tuning: 0, slides: 0, heard: 10, notes: pitches.map((p, i) => ({ at: i, secs: 0.9, pitch: Math.round(p), sung: p, vel: 1, sure: true })) });
const HOW: TuneHow = { to: 'semitones', strength: 1 }, C = { root: 0, scale: 'major' } as const;
const lines = (s: Song) => s.tracks[0].clips.map(c => c.audio!.bends);
const at = (line: TakeLine | undefined, ...secs: number[]) => secs.map(x => +(line ? lineValue(line, x) : 0).toFixed(2) || 0);

describe('putting a recording in tune', () => {
  it('bends each note to the nearest of the keyboard, the key or the chord there, by as much of the way as asked', () => {
    const m = sung(60.3, 63.1, 63.6), go = (s: Song, how: TuneHow) => at(lines(tuned(s, ['c'], () => m, how).song)[0], 0.5, 1.5, 2.5);
    expect(go(songOf(clip(0, 8)), HOW)).toEqual([-0.3, -0.1, 0.4]);
    expect(go(songOf(clip(0, 8)), { ...HOW, strength: 0.5 })).toEqual([-0.15, -0.05, 0.2]);
    const key = songOf(clip(0, 8), { key: C });
    expect(go(key, { to: 'key', strength: 1 })).toEqual([-0.3, 0.9, 0.4]);
    // F major from the third beat on: C stays, E flat goes to E by the key, and E to F
    expect(go({ ...key, chords: [{ beat: 2, root: 5, kind: 'maj' }] } as Song, { to: 'chords', strength: 1 })).toEqual([-0.3, 0.9, 1.4]);
    expect(tuneChoices(key)).toEqual(['key', 'semitones']);
  });

  it('bends notes that are all off together the same way, and counts what is transposed', () => {
    const m = { ...sung(60.45, 62.55, 64.5), tuning: 0.48 };
    expect(at(lines(tuned(songOf(clip(0, 8)), ['c'], () => m, HOW).song)[0], 0.5, 1.5, 2.5)).toEqual([-0.45, -0.55, -0.5]);
    expect(at(lines(tuned(songOf(clip(0, 8, { semis: 0.3 })), ['c'], () => sung(60, 62, 64), HOW).song)[0], 0.5, 1.5)).toEqual([-0.3, -0.3]);
  });

  it('changes only what the clip plays, leaves unsure notes and pauses, and changes nothing the second time', () => {
    const m = sung(60.3, 62.3, 64.3, 65.3);
    m.notes[2].sure = false;
    m.notes[1].secs = 0.4;
    const first = tuned(songOf(clip(0, 8, { at: -1, bends: [[0, 1], [0.8, 1], [0.8, 0]] })), ['c'], () => m, HOW), line = lines(first.song)[0];
    expect(at(line, 0.5, 1.2, 1.7, 2.5, 3.5, 5)).toEqual([1, -0.3, 0, 0, -0.3, 0]);
    expect(first).toMatchObject({ notes: 2, same: false, unheard: 0, late: false });
    expect(first.off).toBeCloseTo(0.3);
    expect(tuned(first.song, ['c'], () => m, HOW)).toMatchObject({ same: true, song: first.song });
    expect(tuned(first.song, ['c'], () => null, HOW)).toMatchObject({ same: true, unheard: 1, notes: 0 });
  });

  it('works backwards, and on pieces, which stay one sound', () => {
    const m = sung(60.3, 62.1), back = tuned(songOf(clip(0, 10, { back: true }), { keys: [{ beat: 9, ...C }] }), ['c'], () => m, HOW);
    expect(at(lines(back.song)[0], 0.5, 1.5)).toEqual([-0.3, -0.1]);
    const cut = splitClips(songOf(clip(0, 8)), ['c'], 1).song, both = lines(tuned(cut, cut.tracks[0].clips.map(c => c.id), () => m, HOW).song);
    expect(both[0]).toEqual(both[1]);
    expect(at(both[0], 0.5, 1.5)).toEqual([-0.3, -0.1]);
  });

  it('keeps what is painted beyond what was listened to, and says so', () => {
    const m = { ...sung(60.3, 62.3), heard: 5 }, bends = [[7, 0], [7, 1], [9, 1], [9, 0]] as const, long = songOf(clip(0, 10, { bends })), done = tuned(long, ['c'], () => m, HOW);
    expect(at(lines(done.song)[0], 0.5, 1.5, 6, 8)).toEqual([-0.3, -0.3, 0, 1]);
    expect(done).toMatchObject({ notes: 2, late: true });
    expect(tuned(songOf(clip(0, 3, { at: -6, bends })), ['c'], () => m, HOW)).toMatchObject({ notes: 0, same: true, late: true, unheard: 0 });
  });

  it('bends pieces as the whole they were cut from, wherever the cut is, and leaves nothing to do again', () => {
    const m = { ...sung(60.3, 62.4, 63.6, 65.2, 60.1, 67.4, 65.8, 64.3), tuning: null }, how: TuneHow = { to: 'key', strength: 1 };
    m.notes.forEach((n, i) => { n.secs = [0.9, 1, 0.98, 1, 0.5, 1, 0.99, 0.7][i]; });
    for (const back of [false, true]) {
      const s = songOf(clip(0, 8, back ? { back, at: -1 } : {}), { key: C, keys: [{ beat: 4, root: 2, scale: 'major' }] }), whole = lines(tuned(s, ['c'], () => m, how).song)[0];
      for (let cut = 0.55; cut < 7.5; cut += 0.0437) {
        const two = splitClips(s, ['c'], cut).song, ids = two.tracks[0].clips.map(c => c.id), done = tuned(two, ids, () => m, how), [a, b] = lines(done.song), secs = back ? 9 - cut : cut;
        expect(a).toEqual(b);
        for (let x = secs - 0.4; x < secs + 0.4; x += 0.0131) expect(Math.abs(lineValue(a!, x) - lineValue(whole!, x)), `cut at ${cut}, ${x} s`).toBeLessThan(0.02);
        expect(tuned(done.song, ids, () => m, how).same, `again, cut at ${cut}`).toBe(true);
      }
    }
  });

  it('puts a hummed tune right, with its vibrato and its length kept', () => {
    const RATE = 24000, off: Tune = [[57.3, 0.6], [60, 0.5], [61.65, 0.6], [60.2, 0.5], [54.7, 0.6], [64, 0.5], [62.35, 0.8]], x = hummed(off, {}, RATE), secs = x.length / RATE;
    const before = melodyOf(x, RATE)!, bends = lines(tuned(songOf(clip(0, 8, { secs })), ['c'], () => before, HOW).song)[0];
    const [y] = makeTake({ channels: [x], rate: RATE, map: evenMap(secs, 1), secs, bends }), after = melodyOf(y, RATE)!;
    expect(y).toHaveLength(x.length);
    expect(after.notes.map(n => n.pitch)).toEqual([57, 60, 62, 60, 55, 64, 62]);
    const away = (m: Melody) => m.notes.map(n => Math.abs(n.sung - Math.round(n.sung)));
    expect(Math.max(...away(before))).toBeGreaterThan(0.25);
    for (const d of away(after)) expect(d).toBeLessThan(0.08);
    after.notes.forEach((n, i) => expect(Math.abs(n.at - before.notes[i].at)).toBeLessThan(0.05));
  });
});
