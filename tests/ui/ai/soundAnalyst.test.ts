// The assistant's analysis of sounds, with sounds made up in place of audio.
import { describe, expect, it, vi } from 'vitest';
import { soundFacts } from '../../../src/core/analysis/soundFacts';
import { makeModule } from '../../../src/core/patch';
import { addTrack, songFromPatch } from '../../../src/core/song';
import type { Patch } from '../../../src/core/types';
import { SoundAnalyst, type AnalystParts } from '../../../src/ui/ai/soundAnalyst';

const RATE = 8000, tone = (hz: number, amp: number, secs = 1) => Float32Array.from({ length: secs * RATE }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / RATE));
const inst = (name: string): Patch => ({ name, modules: [makeModule('audio', 'o')], cables: [] });
const song = addTrack(songFromPatch(inst('Bass')), inst('Pad'), []);

function analyst(o: Partial<AnalystParts> = {}) {
  const parts: AnalystParts = {
    list: () => [{ id: 'a', name: 'Kick' }, { id: 'b', name: 'Bell' }], now: () => 0,
    sample: vi.fn(async (id: string) => (id === 'b' ? null : { id, name: 'Kick', facts: soundFacts([tone(60, 0.5)], RATE) })),
    // Both play low; the pad is louder. The levels given are of a song turned down
    render: vi.fn(async s => ({ rate: RATE, channels: [tone(100, (s.vol ?? 1) * (s.tracks[0].id === song.tracks[0].id ? 0.2 : 0.4), 8)] })),
    facts: async ({ channels, rate }) => soundFacts(channels, rate), ...o,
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

  it('tells where the rest of the mix covers a track, at true levels', async () => {
    const r = await analyst().run({ track: 'Bass', bar: 1, bars: 1 }), out = JSON.parse(r.text);
    expect(out.level).toContain('peak −14.0 dB');
    expect(out.covered).toEqual(['80 Hz to 160 Hz: the rest of the mix is 6 dB louder']);
  });

  it('stops with the answer, and does without what cannot be rendered', async () => {
    const stop = new AbortController();
    stop.abort();
    expect(await analyst({ render: async () => { throw new Error(); } }).run({ track: 'Bass' }, stop.signal)).toEqual({ text: 'The user stopped it.', error: true });
    expect((await analyst({ render: async () => { throw new Error(); } }).run({ track: 'Bass' })).text).toContain('Go on without');
  });
});
