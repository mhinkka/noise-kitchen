// The assistant matching an instrument to a sample, with a search made up in place of the real one.
import { describe, expect, it, vi } from 'vitest';
import { InstrumentMatcher, type MatcherParts } from '../../src/ai/instrumentMatcher';
import { SongEditor } from '../../src/ai/songEditor';
import { freshIds } from '../../src/core/patch';
import { songFromPatch, swapInstrument, updateInstrument, type Song } from '../../src/core/song';
import { shapingKnobs, withKnobs, type Match } from '../../src/core/soundMatch';
import type { Likeness } from '../../src/core/analysis/likeness';
import { presetNamed } from '../../src/presets';

const basic = presetNamed('Basic voice')!.patch, like = (score: number): Likeness => ({ score, apart: 1, tone: score, differs: [] });
/** pick: which start comes nearest; meanwhile: what the user does to the song during the search. */
function matcher(pick = 0, meanwhile: (s: Song, id: string) => Song = s => s) {
  let song: Song = songFromPatch(basic);
  const id = song.tracks[0].id, commit = vi.fn(), match = vi.fn<MatcherParts['match']>(async ({ starts, only }) => {
    song = meanwhile(song, id);
    const from = starts[pick], turned = shapingKnobs(from.patch).filter(only ?? (() => true)).slice(0, 1);
    return { from, patch: withKnobs(from.patch, turned, [0.9]), before: like(40), now: like(88), turned, note: { pitch: 45, vel: 0.8, hold: 0.5, secs: 1 }, tries: 300 } satisfies Match;
  });
  const editor = new SongEditor({ song: () => song, shownTrack: () => id, world: () => { throw new Error('not needed'); }, setSong: s => { song = s; }, openTransaction: () => {}, commit, rendered: async () => {} });
  const parts: MatcherParts = { list: () => [{ id: 'smp-1', name: 'Pluck' }], now: () => 0, instrument: n => presetNamed(n)?.patch, match, sound: async (_, from = 0) => (from > 5 ? null : { rate: 8000, channels: [new Float32Array(10)] }) };
  return { id, match, commit, editor, song: () => song, run: (input: object, signal = new AbortController().signal) => new InstrumentMatcher(parts, editor, () => song).run({ track: id, like: 'pluck', note: 'A2', ...input }, signal) };
}

describe('the assistant matching a sound', () => {
  it('turns the knobs of the track’s instrument, as part of the answer’s one step', async () => {
    const m = matcher(), before = m.song().tracks[0].instrument, filter = before.modules.find(x => x.type === 'vcf')!.id, r = await m.run({ modules: [filter] }), after = m.song().tracks[0].instrument;
    expect(r.error).toBe(false);
    expect(r.text).toMatch(new RegExp(`Alike before: 40.*Now: 88[\\s\\S]*Knobs turned: ${filter}\\.cutoff = `));
    expect(after.modules.map(x => x.id)).toEqual(before.modules.map(x => x.id));
    expect(after.modules.find(x => x.id === filter)!.params.cutoff).not.toBe(before.modules.find(x => x.id === filter)!.params.cutoff);
    expect(m.match.mock.calls[0][0]).toMatchObject({ pitch: 45 });
    m.editor.ended();
    expect(m.commit).toHaveBeenCalledOnce();
  });
  it('gives the track another instrument where that came nearest', async () => {
    const m = matcher(1), r = await m.run({ startFrom: ['own', 'Acoustic bass'] });
    expect(r.text).toContain('“Acoustic bass” now');
    expect(m.song().tracks[0].instrument.name).toBe('Acoustic bass');
  });
  it('keeps what the user turned during the search, and leaves another instrument alone', async () => {
    const res = (s: Song) => s.tracks[0].instrument.modules.find(x => x.type === 'vcf')!.params;
    const turning = matcher(0, (s, id) => updateInstrument(s, id, p => ({ ...p, modules: p.modules.map(m => (m.type === 'vcf' ? { ...m, params: { ...m.params, res: 0.77 } } : m)) }))), r = await turning.run({ modules: [basic.modules.find(x => x.type === 'vcf')!.id] });
    expect(r).toMatchObject({ error: false, text: expect.stringContaining('That was kept') });
    expect(res(turning.song())).toMatchObject({ res: 0.77 });
    expect(res(turning.song()).cutoff).not.toBe(basic.modules.find(x => x.type === 'vcf')!.params.cutoff);
    for (const [pick, input] of [[0, {}], [1, { startFrom: ['own', 'Acoustic bass'] }]] as const) {
      const swapping = matcher(pick, (s, id) => swapInstrument(s, id, { ...freshIds(presetNamed('House bass')?.patch ?? basic), name: 'Mine' }));
      expect(await swapping.run(input)).toMatchObject({ error: true, text: expect.stringContaining('during the search') });
      expect(swapping.song().tracks[0].instrument.name).toBe('Mine');
    }
  });
  it('says what is wrong with what it is asked, and changes nothing once stopped', async () => {
    const m = matcher(), before = m.song(), stop = new AbortController();
    for (const [input, says] of [[{ like: 'Nothing' }, 'not in this browser'], [{ likeFrom: 6, likeTo: 7 }, 'no sound'], [{ note: 'H9' }, 'must be a pitch'], [{ modules: ['x'] }, 'No module “x”'], [{ startFrom: ['Nobody'] }, 'no instrument'], [{ startFrom: ['own'], modules: ['x'] }, 'do not go with']] as const) {
      const r = await m.run(input);
      expect(r).toMatchObject({ error: true });
      expect(r.text).toContain(says);
    }
    stop.abort();
    expect(await m.run({}, stop.signal)).toMatchObject({ error: true });
    expect(m.song()).toBe(before);
  });
});
