// The words of the analysis tool, the check of its input, and the operations on samples that go with it.
import { describe, expect, it } from 'vitest';
import { analysisAsked, coveredIn, loopOf, sampleLine, samplesText, testNoteText } from '../../../src/core/ai/analysisTool';
import { editInstrument, type EditWorld } from '../../../src/core/ai/operations';
import { describeInstrument } from '../../../src/core/ai/songReader';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { barsAround, pieceOf, stretchesOf } from '../../../src/core/analysis/songParts';
import { soundFacts } from '../../../src/core/analysis/soundFacts';
import { tunedTo } from '../../../src/core/multi';
import { makeModule } from '../../../src/core/patch';
import { clipsPlay, sampleInSong } from '../../../src/core/ai/playedAt';
import { addTrack, makeClip, mixTrack, songFromPatch, type Song } from '../../../src/core/song';
import type { Patch } from '../../../src/core/types';

const RATE = 16000;
const tone = soundFacts([Float32Array.from({ length: RATE }, (_, i) => 0.5 * Math.sin(2 * Math.PI * 82 * i / RATE) * Math.exp(-3 * i / RATE))], RATE);
const inst = (name: string): Patch => ({ name, modules: [makeModule('keys', 'k'), makeModule('audio', 'o'), { ...makeModule('multi', 'm'), multi: { zones: [
  { sample: 's1', low: 0, high: 59, root: 40, cents: 0, gain: 1, pan: 0, loop: { from: 100, to: 900, kind: 'forward' } }, { sample: 's2', low: 60, high: 127, root: 64, cents: 5, gain: 0.5, pan: 0 }] } }, makeModule('sampler', 's')], cables: [] });
const three = (): Song => ['Bass', 'Lead'].reduce((s, n) => addTrack(s, inst(n), []), songFromPatch(inst('Drums')));
const world: EditWorld = {
  instrument: () => undefined, moduleType: () => undefined, trackPalette: [], cablePalette: [],
  sample: k => ({ s3: { id: 's3', name: 'Bell C5', root: 72, loop: { from: 5, to: 50, kind: 'both' as const } }, kick: { id: 's4', name: 'Kick' } }[k.toLowerCase()]),
};

describe('what the assistant is told of a sample', () => {
  it('names its note, level, octaves and course, in few characters', () => {
    const s = three(), text = samplesText(s, [{ id: 's1', name: 'Bass', rate: 8363, facts: tone, jump: 0.3 }], ['gone']), out = JSON.parse(text);
    expect(out.samples[0]).toMatchObject({ sample: 'Bass', id: 's1', note: expect.stringMatching(/^E2, [89] cents flat \(sure\)$/) });
    expect(out.samples[0].length).toContain('nothing above 4.18 kHz');
    expect(out.samples[0].loop).toContain('may click');
    expect(out.samples[0].octaves.split(' ')).toHaveLength(10);
    expect(out.notInThisBrowser).toEqual(['gone']);
    expect(out.howToRead).toContain('not hearing');
    expect(text.length).toBeLessThan(2000);
    expect(sampleLine({ id: 's1', name: 'Bass', facts: tone })).toMatch(/^“Bass”: 1\.00 s, E2, [89] cents flat, made of tones/);
  });

  it('is asked for by sample or by track, not by neither', () => {
    const s = three(), [drums, bass] = s.tracks;
    expect(analysisAsked(s, { samples: ['s1'] })).toEqual({ samples: ['s1'] });
    expect(analysisAsked(s, { track: 'Bass', bar: 1, bars: 1 })).toMatchObject({ piece: { track: bass.id }, over: { piece: { without: bass.id } }, at: { from: 0, to: 4 } });
    expect(analysisAsked(s, { track: bass.id, against: 'Drums' })).toMatchObject({ over: { piece: { track: drums.id } } });
    expect(analysisAsked(s, { track: 'mix' })).toMatchObject({ piece: 'mix' });
    for (const bad of [{}, { samples: [] }, { samples: Array(9).fill('x') }, { track: 'Bass', against: 'Bass' }, { track: 'Choir' }, { samples: ['a'], colour: 1 }]) expect(() => analysisAsked(s, bad)).toThrow(ToolInputError);
  });

  it('plays a test note on an instrument alone, at the tempo of the song and without its mix and lines', () => {
    const s = three(), playable: Patch = { ...inst('Bass'), modules: [makeModule('keys', 'k'), { ...makeModule('audio', 'o'), auto: { vol: [[0, 0]] } }] };
    const song: Song = { ...s, bpm: 60, vol: 0.2, tracks: s.tracks.map((t, i) => (i === 1 ? { ...t, instrument: playable, vol: 0.1, pan: 1, mute: true } : t)) };
    const asked = analysisAsked(song, { track: 'Bass', note: 'A3', hold: 2, velocity: 50 });
    if (!('test' in asked)) throw new Error('no test note');
    const { test } = asked, [t, ...more] = test.song.tracks;
    expect(test).toMatchObject({ pitch: 57, hold: 2, at: { from: 4, to: 9 } }); // two seconds held and three to ring, at a beat a second
    expect(more).toEqual([]);
    expect(t).toMatchObject({ vol: 1, pan: 0, clips: [{ start: 4, notes: [{ pitch: 57, start: 0, length: 2, vel: 0.5 }] }] });
    expect(t.mute).toBeFalsy();
    expect(test.song.vol ?? 1).toBe(1);
    expect(t.instrument.modules.every(m => !m.auto)).toBe(true);
    const silent: Song = { ...s, tracks: [{ ...s.tracks[0], instrument: { modules: [makeModule('audio', 'o')], cables: [] } }] };
    expect(() => analysisAsked(silent, { track: silent.tracks[0].id, note: 'C4' })).toThrow(/plays notes/);
    for (const bad of [{ note: 'H9' }, { note: 'C4', bar: 1 }, { note: 'C4', against: 'Bass' }, { note: 'C4', hold: 9 }]) expect(() => analysisAsked(song, { track: 'Bass', ...bad })).toThrow(ToolInputError);
  });

  it('tells what a test note does when it is let go', () => {
    const song = three(), told = (level: (t: number) => number) => JSON.parse(testNoteText({ song, name: 'Bass', pitch: 45, at: { from: 0, to: 4 }, hold: 1 },
      soundFacts([Float32Array.from({ length: RATE * 3 }, (_, i) => 0.5 * level(i / RATE) * Math.sin(2 * Math.PI * 110 * i / RATE))], RATE)));
    const pad = told(t => (t < 1 ? 1 : Math.exp(-(t - 1) * 10)));
    expect(pad.note).toMatch(/^A2, in tune \(sure\)/);
    expect(pad.release).toMatch(/^as loud as ever when let go after 1.00 s, then 20 dB quieter in 2[2-4]\d ms$/);
    expect(told(() => 1).release).toContain('never stops');
    expect(told(t => Math.exp(-t * 9)).release).toBe('it had died away before it was let go');
    // One that falls fast is told by how loud it was just then, not a little before
    expect(told(t => (t < 0.93 ? 1 : t < 1 ? 0.1 : 0.1 * Math.exp(-(t - 1) * 10))).release).toMatch(/^20 dB below its loudest .* in 2[1-5]\d ms$/);
    expect(told(() => 0).level).toContain('silent');
  });

  it('finds the loop a sample is played with, and where one sound covers another', () => {
    expect(loopOf(three(), 's1')).toMatchObject({ from: 100, to: 900 });
    expect(loopOf(three(), 's2')).toBeUndefined();
    expect(coveredIn([-60, -20, -25, -60], [-10, -30, -20, -50])).toEqual([{ octave: 2, louder: 5 }]);
  });

  it('shows in an instrument which samples play, with their keys', () => {
    const multi = (describeInstrument(inst('x'), false, id => (id === 's1' ? 'Low' : undefined)).modules as Record<string, unknown>[]).find(m => m.type === 'multi')!;
    expect(multi.zones).toEqual([
      { zone: 1, sample: 's1', name: 'Low', keys: 'C-1 to B3', root: 'E2', loop: { from: 100, to: 900, kind: 'forward' } },
      { zone: 2, sample: 's2', name: 'not known here', keys: 'C4 to G9', root: 'E4', cents: 5, volume: '50%' }]);
  });
});

describe('how the song plays a sample', () => {
  /** MULTI with s1 on its own note E2 over the low keys, patched to KEYS, and a clip of these notes. */
  const played = (pitches: number[], instrument = inst('Shake')): Song => {
    const s = songFromPatch({ ...instrument, cables: [{ id: 'c', color: '#ffffff', from: { m: 'k', p: 'voct' }, to: { m: 'm', p: 'voct' } }] });
    return { ...s, bpm: 60, tracks: [{ ...s.tracks[0], clips: [makeClip(0, 16, pitches.map((pitch, i) => ({ pitch, start: i, length: 0.5, vel: 0.8 })))] }] };
  };

  it('is told with its analysis: the note it plays most, and how much faster and shorter that is', () => {
    const low = played([52, 52, 45]);
    expect(sampleInSong(low, 's1', 0.4)).toEqual([`“Shake” (${low.tracks[0].id}) plays it mostly at E3, 12 semitones above its own note, so 2.00 times as fast: brighter`]); // it loops
    expect(sampleInSong(played([76, 76, 64]), 's2', 0.4)[0]).toMatch(/E5, 12 semitones above its own note, so 2\.\d+ times as fast: brighter, and (199|200) ms long in place of 400 ms$/);
    expect(sampleInSong(played([40]), 's1', 0.4)[0]).toContain('sounds as measured');
    expect(sampleInSong(played([40]), 's2', 0.4)).toEqual([]);
    expect(sampleInSong(three(), 's1', 0.4)).toEqual([]); // nothing is patched to its pitch
    expect(JSON.parse(samplesText(played([52]), [{ id: 's1', name: 'Shake', facts: tone }], [])).samples[0].inTheSong).toHaveLength(1);
  });

  it('is told with the instrument: its notes, how long and how hard', () => {
    const s = played([76, 76, 64]);
    expect(clipsPlay(s, s.tracks[0])).toEqual({ mostOften: 'E5 ×2, E4 ×1', pitches: '2, from E4 to E5', held: 'mostly about 500 ms', velocity: 'mostly about 80%' });
    expect(clipsPlay(three(), three().tracks[0])).toBeUndefined();
  });
});

describe('the pieces of a song', () => {
  it('leave out one track, or keep one, as they are heard now', () => {
    const s = three(), [a, b, c] = s.tracks, ids = (x: Song | null) => x?.tracks.map(t => t.id);
    expect(ids(pieceOf(s, { without: b.id }))).toEqual([a.id, c.id]);
    expect(ids(pieceOf(s, { track: b.id }))).toEqual([b.id]);
    const muted = mixTrack(s, a.id, { mute: true });
    expect(ids(pieceOf(muted, { without: b.id }))).toEqual([c.id]);
    expect(pieceOf(muted, { track: a.id })).toBeNull();
    // Alone in solo, it has no rest to be heard against
    expect(pieceOf(mixTrack(s, b.id, { solo: true }), { without: b.id })).toBeNull();
  });

  it('are whole bars, of the loop first', () => {
    const s: Song = { ...three(), loop: { start: 4, end: 12 } };
    s.tracks[0] = { ...s.tracks[0], clips: [{ id: 'c', kind: 'notes', start: 0, length: 64, notes: [] }] };
    expect(barsAround(s, { from: 5, to: 9.5 })).toEqual({ from: 4, to: 12 });
    expect(barsAround(s, { from: 90, to: 99 })).toEqual({ from: 60, to: 64 });
    expect(stretchesOf(s, { from: 0, to: 7 })).toEqual([{ id: 'loop', at: { from: 4, to: 12 } }, { id: 'seen', at: { from: 0, to: 8 } }]);
  });
});

describe('operations on samples', () => {
  const s = three(), edit = (...ops: unknown[]) => editInstrument(s, s.tracks[0].id, [], ops, world), after = (...ops: unknown[]) => edit(...ops).song.tracks[0].instrument.modules;
  const zones = (...ops: unknown[]) => after(...ops).find(m => m.id === 'm')!.multi!.zones;

  it('choose, add, change and remove', () => {
    expect(after({ op: 'setSample', module: 's', sample: 'kick' }).find(m => m.id === 's')!.sample).toBe('s4');
    expect(zones({ op: 'addZone', module: 'm', sample: 's3', low: 'C5' })).toHaveLength(3);
    expect(zones({ op: 'addZone', module: 'm', sample: 's3' })[2]).toMatchObject({ sample: 's3', root: 72, loop: { from: 5, to: 50, kind: 'both' } });
    expect(zones({ op: 'changeZone', module: 'm', zone: 1, root: 'F2', cents: 14, volume: 80, loop: false })[0]).toEqual({ sample: 's1', low: 0, high: 59, root: 41, cents: 14, gain: 0.8, pan: 0 });
    expect(zones({ op: 'removeZone', module: 'm', zone: 1 }).map(z => z.sample)).toEqual(['s2']);
    expect(edit({ op: 'changeZone', module: 'm', zone: 2, cents: 0 }).changes[0].text).toMatch(/^Changed sample 2 of MULTI: 0 cents in “/);
  });

  it('refuse what is not there', () => {
    for (const bad of [{ op: 'setSample', module: 'm', sample: 'kick' }, { op: 'addZone', module: 's', sample: 'kick' }, { op: 'addZone', module: 'm', sample: 'nobody' }, { op: 'changeZone', module: 'm', zone: 3, cents: 1 },
      { op: 'changeZone', module: 'm', zone: 1 }, { op: 'changeZone', module: 'm', zone: 1, loop: { from: 9, to: 3 } }, { op: 'changeZone', module: 'm', zone: 1, tune: 3 }]) expect(() => edit(bad), JSON.stringify(bad)).toThrow(ToolInputError);
  });

  it('tune a sample to the note it has', () => {
    expect(tunedTo(39.86)).toEqual({ root: 40, cents: 14 });
    expect(tunedTo(60.3)).toEqual({ root: 60, cents: -30 });
  });
});
