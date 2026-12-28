// The assistant's analysis of sounds, with sounds made up in place of audio.
import { describe, expect, it, vi } from 'vitest';
import { likenessFound } from '../../src/core/analysis/likeness';
import { soundFacts } from '../../src/core/analysis/soundFacts';
import { makeModule } from '../../src/core/patch';
import { addTrack, songFromPatch } from '../../src/core/song';
import type { Patch } from '../../src/core/types';
import { SoundAnalyst, type AnalystParts } from '../../src/ai/soundAnalyst';
import { LIMITER_LIFT } from '../../src/core/mastering';
import type { Song } from '../../src/core/song';

const RATE = 8000, tone = (hz: number, amp: number, secs = 1) => Float32Array.from({ length: secs * RATE }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / RATE));
const inst = (name: string): Patch => ({ name, modules: [makeModule('audio', 'o')], cables: [] });
const song = addTrack(songFromPatch(inst('Bass')), inst('Pad'), []);

function analyst(o: Partial<AnalystParts> = {}) {
  const parts: AnalystParts = {
    list: () => [{ id: 'a', name: 'Kick' }, { id: 'b', name: 'Bell' }], now: () => 0,
    sample: vi.fn(async (id: string) => (id === 'b' ? null : { id, name: 'Kick', facts: soundFacts([tone(60, 0.5)], RATE) })),
    // Both play low; the pad is louder. The levels are those before the limiter's lift
    render: vi.fn(async (s: Song) => [{ rate: RATE, channels: [tone(100, (s.vol ?? 1) * (s.tracks[0].id === song.tracks[0].id ? 0.2 : 0.4) / LIMITER_LIFT, 8)] }]),
    melody: async () => null, music: async () => null, drums: async () => null, waves: async () => false,
    facts: async ({ channels, rate }) => soundFacts(channels, rate),
    sound: async id => (id === 'a' ? { channels: [tone(440, 0.5)], rate: RATE } : null),
    likeness: async (to, of, passage) => likenessFound({ like: { to: to.channels[0], toRate: to.rate, of: of.channels[0], ofRate: of.rate, passage } }).likeness, ...o,
  };
  return { parts, run: (input: unknown, signal = new AbortController().signal) => new SoundAnalyst(parts).run(song, input, signal) };
}

describe('analysing for the assistant', () => {
  it('finds samples by name, and says which are missing', async () => {
    const r = await analyst().run({ samples: ['kick', 'Bell', 'Snare'] }), out = JSON.parse(r.text);
    expect(r).toMatchObject({ error: false, chip: 'Analysed “Kick”' });
    expect(out.notInThisBrowser).toEqual(['Bell', 'Snare']);
    expect((await analyst().run({ samples: ['Snare'] })).error).toBe(true);
  });

  it('tells the melody of a sample without one clear note, and does not look for it in one with', async () => {
    const heard = { notes: [57, 60, 62].map((pitch, i) => ({ at: i * 0.5, secs: 0.4, pitch, sung: pitch, vel: 0.8, sure: pitch !== 60 })), tuning: 0.2, slides: 0.1, heard: 2 }, melody = vi.fn(async () => heard);
    const nothing = await analyst({ melody }).run({ samples: ['kick'] });
    expect(melody).not.toHaveBeenCalled();
    expect(nothing.text).not.toContain('melody');
    const sung = async (id: string) => ({ id, name: 'Hum', facts: { ...soundFacts([tone(220, 0.5)], RATE), pitch: null } });
    const out = JSON.parse((await analyst({ melody, sample: sung }).run({ samples: ['kick'] })).text).samples[0];
    expect(out.melody).toMatchObject({ notes: '3, of which 1 not sure (?)', tuning: 'all of it 20 cents sharp, left out of the notes', startLengthNote: '0.00 0.40 A3, 0.50 0.40 C4?, 1.00 0.40 D4' });
    expect(out.melody).not.toHaveProperty('slides');
    const calls = { notes: heard.notes.map((n, i) => ({ ...n, pitch: n.pitch + i * 12 })), tuning: null, slides: 0.5, heard: 2 };
    const told = JSON.parse((await analyst({ melody: async () => calls, sample: sung }).run({ samples: ['kick'] })).text).samples[0].melody;
    expect(told).toMatchObject({ range: 'A3 to D6', tuning: expect.stringContaining('none'), slides: expect.stringContaining('50%'), leaps: expect.stringContaining('not mistakes') });
    expect(JSON.parse((await analyst({ sample: sung }).run({ samples: ['kick'] })).text).samples[0].melody).toContain('none that could be followed');
  });

  it('tells where the rest of the mix covers a track, at true levels', async () => {
    const r = await analyst().run({ track: 'Bass', bar: 1, bars: 1 }), out = JSON.parse(r.text);
    expect(out.level).toContain('peak −14.0 dB');
    expect(out.covered).toEqual(['80 Hz to 160 Hz: the rest of the mix is 6 dB louder']);
    expect(out).toMatchObject({ sides: 'mono', partials: expect.stringMatching(/^100 Hz 0/), course: expect.any(Array) });
    expect(out).not.toHaveProperty('character'); // many notes together look like noise
    expect(r.text.length).toBeLessThan(2400);
  });

  it('plays the same note on two tracks to compare them', async () => {
    const keyed = (name: string): Patch => ({ name, modules: [makeModule('keys', 'k'), makeModule('audio', 'o')], cables: [] }), two = addTrack(songFromPatch(keyed('New')), keyed('Old'), []);
    const { parts } = analyst(), r = await new SoundAnalyst(parts).run(two, { track: 'New', against: 'Old', note: 'A5', hold: 0.1 }, new AbortController().signal), out = JSON.parse(r.text);
    expect(parts.render).toHaveBeenCalledTimes(2);
    expect(out.sound).toBe(`A5 on the instrument of New (${two.tracks[0].id}), by itself`); // a copy has the same name
    expect(out.against).toMatchObject({ sound: `A5 on the instrument of Old (${two.tracks[1].id}), by itself`, release: expect.any(String) });
    expect(r.chip).toBe('Analysed A5 on New against Old');
    expect(out.against.alike).toMatch(/^100 of 100/);
  });

  it('tells how alike a note is to a sample, and warns of another pitch', async () => {
    const keyed: Patch = { name: 'New', modules: [makeModule('keys', 'k'), makeModule('audio', 'o')], cables: [] }, one = songFromPatch(keyed), signal = new AbortController().signal;
    const { parts } = analyst(), a = new SoundAnalyst(parts), r = await a.run(one, { track: 'New', note: 'E5', like: 'Kick', likeTo: 0.5 }, signal), out = JSON.parse(r.text);
    expect(out.like).toMatchObject({ sample: 'Kick, 0 s to 0.5 s', alike: expect.stringMatching(/^\d+ of 100/), thisSoundBesideIt: expect.any(Array), note: expect.stringContaining('A4') });
    expect(r.chip).toBe('Analysed E5 on New against “Kick”');
    expect((await a.run(one, { track: 'New', bars: 1, bar: 1, like: 'Kick' }, signal)).text).toContain('of 100');
    for (const bad of [{ like: 'Bell' }, { like: 'none' }, { likeTo: 1 }, { like: 'Kick', likeFrom: 2, likeTo: 1 }]) expect((await a.run(one, { track: 'New', note: 'A4', ...bad }, signal)).error, JSON.stringify(bad)).toBe(true);
  });

  it('stops with the answer, and does without what cannot be rendered', async () => {
    const stop = new AbortController();
    stop.abort();
    expect(await analyst({ render: async () => { throw new Error(); } }).run({ track: 'Bass' }, stop.signal)).toEqual({ text: 'The user stopped it.', error: true });
    expect((await analyst({ render: async () => { throw new Error(); } }).run({ track: 'Bass' })).text).toContain('Go on without');
  });
});
