// The assistant's measuring, with renders made up in place of audio.
import { describe, expect, it, vi } from 'vitest';
import { busiest } from '../../src/core/ai/measureTool';
import { songOfParts, type MidiPart } from '../../src/core/midiImport';
import type { Note, Song } from '../../src/core/song';
import { SongMeasurer, type MeasureParts } from '../../src/ai/songMeasurer';
import { savedHere } from '../../src/ui/ai/browserKept';
import { PRESETS } from '../../src/presets';

const RATE = 8000, poly = savedHere.instrument(PRESETS.find(p => p.gm === 49)!.name)!;
const notes = (...bars: number[]): Note[] => bars.map(b => ({ pitch: 60, start: (b - 1) * 4, length: 4, vel: 0.8 }));
const part = (name: string, n: Note[]) => ({ part: { name, gm: 49, notes: n, vol: 1, pan: 0 } as MidiPart, instrument: poly });
/** Sixteen bars of two seconds each: the melody throughout, chords in bars 9 to 12, bells in bar 1 only. */
const song = (): Song => songOfParts({ bpm: 120, beatsPerBar: 4, parts: [], remarks: [] }, 'Tune', [
  part('Melody', notes(...Array.from({ length: 16 }, (_, i) => i + 1))), part('Chords', notes(9, 10, 11, 12)), part('Bells', notes(1))]);

/** Renders a tone for the whole and each track, as loud as the song's output and that track; the clock moves on by `each` ms with every render. */
function measurer(o: Partial<MeasureParts> = {}, each = 0) {
  let now = 0;
  const render = vi.fn(async (s: Song, { from, to }: { from: number; to: number }, ids: readonly string[]) => {
    now += each;
    return [s.tracks[0], ...ids.map(id => s.tracks.find(t => t.id === id)!)].map(t => ({
      rate: RATE, channels: [Float32Array.from({ length: (to - from) / 2 * RATE }, (_, i) => (s.vol ?? 1) * t.vol * Math.sin(2 * Math.PI * 1000 * i / RATE))],
    }));
  });
  return { render, run: (s: Song, input: unknown = {}, signal = new AbortController().signal) => new SongMeasurer({ render, most: 15, load: async () => 0.2, loads: async (_whole, parts) => parts.map(p => p.modules.length / 20), now: () => now, ...o }).run(s, input, signal) };
}

describe('measuring a song', () => {
  it('takes the bars where most plays, and a track that rests there where it plays', async () => {
    const s = song(), { render, run } = measurer(), r = await run(s), out = JSON.parse(r.text);
    expect(busiest(s, s.tracks, 4)).toEqual({ from: 32, to: 48 });
    expect(out.measured).toBe('bars 9 to 12');
    expect(r.chip).toBe('Measured how loud bars 9 to 12 are');
    expect(render.mock.calls[0][1]).toEqual({ from: 28, to: 48 }); // from a bar before
    expect(out.tracks.map((t: { track: string; measuredAt?: string }) => [t.track, t.measuredAt])).toEqual([['Melody', undefined], ['Chords', undefined], ['Bells', 'bars 1 to 4']]);
    // Two renders: the whole with the two tracks that play there, and the bells by themselves
    expect(render.mock.calls.map(c => [c[0].tracks.length, c[2].length])).toEqual([[3, 2], [1, 1]]);
    expect(out.computer).toContain('20%');
    expect(out).not.toHaveProperty('heaviestTracks');
  });

  it('tells levels as they are heard after the limiter’s lift, and what the limiter does by what comes to it', async () => {
    const out = JSON.parse((await measurer().run(song())).text);
    expect(out.whole.peak).toBe('+1.9 dB');
    expect(parseFloat(out.whole.loudness)).toBeCloseTo(-1.1, 0);
    expect(out.whole.limiter).toContain('highest peaks');
    expect(out.tracks[0].againstWhole).toBe('0.0 LU');
    expect(JSON.parse((await measurer().run({ ...song(), vol: 0.75 })).text).whole.limiter).toContain('nothing to do');
  });

  it('takes no more tracks at once than can be rendered, and the rest after them', async () => {
    const { render, run } = measurer({ most: 1 }), out = JSON.parse((await run(song())).text);
    expect(render.mock.calls.map(c => c[2].length)).toEqual([1, 1, 1]);
    expect(out.tracks.map((t: { track: string }) => t.track)).toEqual(['Melody', 'Chords', 'Bells']);
  });

  it('measures the bars named, and refuses what is not there or too long', async () => {
    const { run } = measurer(), s = song();
    const out = JSON.parse((await run(s, { bar: 3, bars: 2 })).text);
    expect(out.measured).toBe('bars 3 to 4');
    expect(out.tracks[2]).not.toHaveProperty('measuredAt');
    for (const [input, why] of [[{ bar: 17 }, /1 to 16/], [{ bars: 11 }, /20 seconds/], [{ bar: 1.5 }, /whole/], [{ beat: 1 }, /takes no/]] as const) {
      const r = await run(s, input);
      expect(r.error).toBe(true);
      expect(r.text).toMatch(why);
    }
    expect((await run({ ...s, tracks: s.tracks.map(t => ({ ...t, mute: true })) })).text).toMatch(/Nothing in the song can be heard/);
  });

  it('leaves tracks out when it has taken long, and says which', async () => {
    const out = JSON.parse((await measurer({}, 70_000).run(song())).text);
    expect(out.tracks).toHaveLength(2);
    expect(out.notMeasured).toContain('Bells');
  });

  it('names the heaviest tracks of a heavy song, and goes on where nothing can be timed', async () => {
    const out = JSON.parse((await measurer({ load: async p => p.modules.length / 20 }).run(song())).text);
    expect(out.heaviestTracks).toHaveLength(3);
    expect(out.computer).toContain('crackle');
    // A frozen track plays as a recording, so its modules cost nothing
    const s = song(), frozen = { ...s, tracks: s.tracks.map((t, i) => (i ? t : { ...t, frozen: true, follow: true })) };
    const less = JSON.parse((await measurer({ load: async p => p.modules.length / 20 }).run(frozen)).text);
    expect(less.computer).toMatch(/Frozen tracks are left out/);
    expect(parseInt(less.computer.match(/about (\d+)%/)[1])).toBeLessThan(parseInt(out.computer.match(/about (\d+)%/)[1]));
    expect(JSON.parse((await measurer({ load: async () => { throw new Error('no'); } }).run(song())).text)).not.toHaveProperty('computer');
  });

  it('ends when the user stops it, and says when it could not be done', async () => {
    const stop = new AbortController();
    const render: MeasureParts['render'] = async (_s, _at, _ids, cancelled) => { stop.abort(); expect(cancelled()).toBe(true); throw new Error('cancelled'); };
    expect((await measurer({ render }).run(song(), {}, stop.signal)).text).toMatch(/stopped/);
    expect(await measurer({ render: async () => { throw new Error('no audio'); } }).run(song())).toMatchObject({ error: true, text: expect.stringMatching(/Go on without/) });
  });
});
