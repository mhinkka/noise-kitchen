// The assistant on the sounds of a KIT: what it is told of them, and changing them, also to a note of an instrument, which is recorded first.
import { describe, expect, it } from 'vitest';
import { MOST_RECORDED, wantedDrums, type WantedDrum } from '../../../src/core/ai/kitOps';
import { editInstrument, type EditWorld } from '../../../src/core/ai/operations';
import { describeInstrument } from '../../../src/core/ai/songReader';
import { songFromPatch, type Song } from '../../../src/core/song';
import type { Patch } from '../../../src/core/types';
import { DrumPreparer } from '../../../src/ai/drumPreparer';
import { build } from '../../../src/presetKit';

const KIT = build([['kit', 'kit'], ['out', 'audio']], 'kit.l>out.l');
const PLUCK: Patch = { ...build([['keys', 'keys'], ['vco', 'vco'], ['out', 'audio']], 'keys.pv>vco.voct vco.saw>out.l'), name: 'Pluck', category: 'Plucks & bells' };
const DEAF: Patch = { ...build([['vco', 'vco'], ['out', 'audio']], 'vco.saw>out.l'), name: 'Drone' };
/** A browser with a sample, two instruments, and the ids of what was recorded there. */
const world = (recorded: readonly string[] = []): EditWorld => ({
  instrument: name => [PLUCK, DEAF].find(p => p.name === name), moduleType: () => undefined, trackPalette: ['#111111'], cablePalette: ['#222222'],
  sample: key => (key === 'Door' || key === 's1' ? { id: 's1', name: 'Door' } : recorded.includes(key) ? { id: key, name: 'made' } : undefined),
});
const song = songFromPatch(KIT);
const set = (s: Song, o: object, w = world()) => editInstrument(s, s.tracks[0].id, [], [{ op: 'setDrum', module: 'kit', ...o }], w);
const kitOf = (s: Song) => s.tracks[0].instrument.modules[0].kit;
const HARD = { plays: { instrument: 'Pluck', note: 'C3' } };

describe('setDrum', () => {
  it('gives drums another sound, a sample and settings, and back', () => {
    const clap = set(song, { drum: 'Cowbell', plays: 'Hand Clap', tune: 3, volume: 150, pan: -20 });
    expect(kitOf(clap.song)).toEqual({ 56: { drum: 39, tune: 3, gain: 1.5, pan: -0.2 } });
    expect(clap.changes[0]).toMatchObject({ module: 'kit', text: expect.stringMatching(/^Changed Cowbell of KIT: now the sound of Hand Clap, tune \+3 st, volume 150%, pan /) });
    const door = set(clap.song, { drum: [36, 'Cowbell'], plays: { sample: 'Door' } });
    expect(kitOf(door.song)).toEqual({ 36: { sample: 's1' }, 56: { sample: 's1', tune: 3, gain: 1.5, pan: -0.2 } });
    expect(kitOf(set(door.song, { drum: 56, plays: 'own' }).song)).toEqual({ 36: { sample: 's1' }, 56: { tune: 3, gain: 1.5, pan: -0.2 } });
    expect(kitOf(set(door.song, { drum: 56, reset: true, decay: 0.5 }).song)).toEqual({ 36: { sample: 's1' }, 56: { decay: 0.5 } });
    expect(kitOf(set(door.song, { drum: 'all', reset: true }).song)).toBeUndefined();
  });

  it('puts a note of an instrument on a drum once it is recorded, and says when it could not be', async () => {
    const op = { op: 'setDrum', module: 'kit', drum: 'Cowbell', ...HARD }, [d] = wantedDrums([op, op], world());
    expect(d).toMatchObject({ name: 'Pluck', pitch: 48, category: 'Plucks & bells' });
    expect(kitOf(set(song, { drum: 56, ...HARD }, world([d.id])).song)).toEqual({ 56: { sample: d.id, made: { name: 'Pluck', pitch: 48, own: true } } });
    expect(() => set(song, { drum: 56, ...HARD })).toThrow(/makes no sound at C3/);
  });

  it('says what is wrong', () => {
    for (const [o, says] of [[{ drum: 56 }, /something to change/], [{ drum: 'Gong', plays: 'own' }, /not a drum/], [{ drum: 90, tune: 1 }, /no drum at/], [{ drum: 56, plays: 'Gong' }, /not a drum/], [{ drum: 56, plays: { sample: 'Cat' } }, /no sample/],
      [{ drum: 56, plays: {} }, /either/], [{ drum: 56, plays: { instrument: 'Drone' } }, /plays notes/], [{ drum: 56, plays: { instrument: 'Pluck', note: 'H9' } }, /must be a note/], [{ drum: 56, volume: 300 }, /from 0 to 200/], [{ drum: 56, tune: 1, tone: 3 }, /tone/], [{ module: 'out', drum: 56, tune: 1 }, /for a KIT/]] as const) {
      expect(() => set(song, o), JSON.stringify(o)).toThrow(says);
    }
  });

  it('is told of what differs from the usual, and nothing of an untouched kit', () => {
    const told = (s: Song) => (describeInstrument(s.tracks[0].instrument, false, () => 'Door').modules as Record<string, unknown>[])[0].drumSounds;
    expect(told(song)).toBeUndefined();
    const s = set(set(song, { drum: 56, plays: 39, volume: 50 }).song, { drum: 36, plays: { sample: 's1' } }).song;
    expect(told(s)).toEqual({ 'Bass Drum 1 (36)': { plays: { sample: 's1', name: 'Door' } }, 'Cowbell (56)': { plays: 'the sound of Hand Clap (39)', volume: '50%' } });
  });
});

describe('recording instruments for it', () => {
  const run = async (operations: unknown, stop?: AbortController) => {
    const done: WantedDrum[] = [], p = new DrumPreparer({ instrument: world().instrument, record: async d => { done.push(d); stop?.abort(); if (d.pitch === 40) throw new Error('no'); } });
    return { says: await p.prepare({ operations }, (stop ?? new AbortController()).signal), notes: done.map(d => d.pitch) };
  };
  const note = (n: number) => ({ op: 'setDrum', module: 'kit', drum: 56, plays: { instrument: 'Pluck', note: n } });

  it('records each note once, goes on after one that fails, and leaves all else to the edit', async () => {
    expect(await run([note(40), note(41), note(41), { op: 'setKnob' }, { op: 'setDrum', drum: 'Gong', plays: { instrument: 'Pluck' } }, null])).toEqual({ says: undefined, notes: [40, 41] });
    expect(await run('nonsense')).toEqual({ says: undefined, notes: [] });
  });

  it('records no more than it should, and stops when it is told to', async () => {
    expect(await run(Array.from({ length: MOST_RECORDED + 1 }, (_, i) => note(30 + i)))).toMatchObject({ says: { error: true }, notes: [] });
    expect(await run([note(41), note(42)], new AbortController())).toMatchObject({ says: { error: true }, notes: [41] });
  });
});
