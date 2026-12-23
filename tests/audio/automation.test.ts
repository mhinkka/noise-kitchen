// Automated knobs on the running engine: they follow their lines while the song plays, and keep their own values beside.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFakeAudio, renewed } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import { withLine, type Line } from '../../src/core/automation';
import { setKnob, storeScene } from '../../src/core/scenes';
import { MASTER, MIX } from '../../src/core/mixLines';
import { putLine } from '../../src/core/trackLines';
import { engineId, makeClip, mixTrack, putClip, setTempo, songFromPatch, updateInstrument, type Song } from '../../src/core/song';
import type { Patch } from '../../src/core/types';
import { build } from '../../src/presetKit';

let Engine: typeof EngineType;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
});

/** The drive from 0 to 1 over the first four beats. A plain knob, so that its values are easy to tell. */
const RISE: Line = [[0, 0], [4, 1]];

describe('Automation', () => {
  let engine: EngineType, song: Song, id: string;
  const ctx = () => engine.ctx as unknown as { currentTime: number };
  /** Runs the module clock for some seconds. */
  const run = (seconds: number) => { for (let i = Math.round(seconds / Engine.TICK); i > 0; i--) { engine.tick(); ctx().currentTime += Engine.TICK; } };
  const sync = (s: Song) => { song = s; engine.syncSong(s); };
  const edit = (fn: (p: Patch) => Patch) => sync(updateInstrument(song, id, fn));
  const heard = (knob = 'level', module = 'vca') => (engine.get(engineId(id, module)) as unknown as { params: Record<string, number> } | undefined)?.params[knob];

  beforeEach(() => {
    engine = new Engine();
    const s = setTempo(songFromPatch(withLine(setKnob(voicePatch(), 'vca', 'level', 0.3), 'vca', 'level', RISE)), 60);
    id = s.tracks[0].id;
    sync(putClip(s, id, makeClip(0, 8)));
  });

  it('follows the line while the song plays, and has its own value back once it no longer rings', () => {
    run(1);
    expect(heard()).toBe(0.3);
    engine.transport.play();
    run(2.05); // the first beat comes 0.05 s after Play
    expect(heard()).toBeCloseTo(0.5, 1);
    run(3);
    expect(heard()).toBe(1);
    engine.transport.stop();
    run(1);
    expect(heard()).toBe(1);
    run(2);
    expect(heard()).toBe(0.3);
  });
  it('gives a knob back at once when the song is changed after a stop, so that turning it is heard', () => {
    engine.transport.play();
    run(5);
    engine.transport.stop();
    edit(p => setKnob(p, 'vca', 'level', 0.6));
    expect(heard()).toBe(0.6);
  });
  it('goes on over an edit of the song, and keeps what a knob was turned to for after it', () => {
    engine.transport.play();
    run(2.05);
    const before = heard()!;
    edit(p => setKnob(setKnob(p, 'vca', 'level', 0.8), 'vcf', 'res', 0.2));
    expect(Math.abs(heard()! - before)).toBeLessThan(0.03);
    expect(heard('res', 'vcf')).toBe(0.2);
    engine.transport.stop();
    run(3);
    expect(heard()).toBe(0.8);
  });
  it('follows a line drawn while it plays, and lets go of one that is taken away', () => {
    engine.transport.play();
    run(2.05);
    edit(p => withLine(p, 'vca', 'level', [[0, 0.1]]));
    expect(heard()).toBe(0.1);
    edit(p => withLine(p, 'vca', 'level', []));
    expect(heard()).toBe(0.3);
  });
  it('goes where the playhead is moved, and round with a loop', () => {
    engine.transport.play();
    run(0.5);
    engine.transport.seek(3);
    run(0.2);
    expect(heard()).toBeGreaterThan(0.7);
    sync({ ...song, loop: { start: 0, end: 1 } });
    engine.transport.seek(0);
    run(2.3);
    expect(heard()).toBeLessThan(0.45);
  });
  it('drives the modules of a track that is switched on, and those built again, at once', () => {
    engine.transport.play();
    run(5);
    const on = song;
    sync(mixTrack(song, id, { off: true }));
    expect(heard()).toBeUndefined();
    run(0.1);
    sync(on);
    expect(heard()).toBe(1);
    edit(p => ({ ...p, cables: p.cables.map(c => (c.from.m === 'keys' ? { ...c, from: { ...c.from, p: c.from.p === 'voct' ? 'pv' : 'pg' } } : c)) }));
    expect(heard()).toBe(1); // of the first voice
    expect((engine as unknown as { mods: Map<string, { voices?: { params: Record<string, number> }[] }> }).mods.get(engineId(id, 'vca'))!.voices!.map(v => v.params.level)).toEqual([1, 1, 1, 1]);
  });
  describe('a knob turned while the song plays', () => {
    const offLine = () => engine.automation.offLine;
    /** Turns the knob as the rack does. */
    const turn = (v: number) => { engine.automation.take(engineId(id, 'vca'), 'level'); edit(p => setKnob(p, 'vca', 'level', v)); };
    it('stays where it was put, until it is sent back to its line', () => {
      let told = 0;
      engine.automation.subscribe(() => { told++; });
      engine.transport.play();
      run(2.05);
      expect(engine.automation.heard(engineId(id, 'vca'), 'level')).toBeCloseTo(0.5, 1);
      turn(0.9);
      run(1);
      expect([heard(), offLine(), told]).toEqual([0.9, 1, 1]);
      expect(engine.automation.heard(engineId(id, 'vca'), 'level')).toBeUndefined();
      turn(0.8);
      expect([heard(), told]).toEqual([0.8, 1]);
      engine.automation.back();
      run(0.1);
      expect([heard()! > 0.7 && heard()! < 0.85, offLine(), told]).toEqual([true, 0, 2]);
      engine.transport.stop();
      run(3);
      expect(heard()).toBe(0.8);
    });
    it('is back on its line when the song has been stopped, or when the line is gone', () => {
      engine.transport.play();
      run(1);
      turn(0.9);
      engine.transport.stop();
      run(0.1);
      expect(offLine()).toBe(0);
      engine.transport.play();
      run(1);
      expect(heard()).not.toBe(0.9);
      turn(0.9);
      edit(p => withLine(p, 'vca', 'level', []));
      expect([heard(), offLine()]).toEqual([0.9, 0]);
    });
    it('is as ever while the song is stopped, and without a line', () => {
      turn(0.9);
      expect([heard(), offLine()]).toEqual([0.9, 0]);
      engine.transport.play();
      run(1);
      engine.automation.take(engineId(id, 'vcf'), 'res');
      expect(offLine()).toBe(0);
    });
  });
  it('jumps with the notes in a song that swings', () => {
    edit(p => withLine(p, 'vca', 'level', [[0, 0], [0.5, 0], [0.5, 1]]));
    sync({ ...song, swing: { unit: 0.5, share: 2 / 3 } });
    engine.transport.play();
    run(0.65); // a straight half beat has gone by, the swung one comes at 0.05 + 0.667
    expect(heard()).toBe(0);
    run(0.1);
    expect(heard()).toBe(1);
  });
  it('moves the knobs of resting voices without waking them', () => {
    edit(() => withLine(build([['keys', 'keys'], ['vco', 'vco'], ['env', 'adsr'], ['vca', 'vca'], ['out', 'audio']],
      'keys.pv>vco.voct vco.saw>vca.in keys.pg>env.gate env.env>vca.cv vca.out>out.l'), 'vco', 'fine', [[0, -1], [4, 1]]));
    const vco = (engine as unknown as { mods: Map<string, { resting: boolean[]; voices: { params: Record<string, number> }[] }> }).mods.get(engineId(id, 'vco'))!;
    engine.transport.play();
    run(5);
    expect(vco.resting).toEqual([true, true, true, true]);
    expect(vco.voices.map(v => v.params.fine)).toEqual([1, 1, 1, 1]);
  });
  it('goes on after the audio was started again', async () => {
    engine.transport.play();
    run(2.05);
    await renewed(engine);
    run(0.1);
    expect(heard()).toBeGreaterThan(0.45);
    engine.transport.stop();
    run(3);
    expect(heard()).toBe(0.3);
  });

  describe('the mix', () => {
    /** What a track's strip has been driven to, by spying on it. */
    const strip = () => {
      const bus = (engine as unknown as { buses: Map<string, { drive(p: string, v: number | undefined): void }> }).buses.get(id)!;
      const got: Record<string, number | undefined> = {};
      const drive = bus.drive.bind(bus);
      bus.drive = (p, v) => { got[p] = v; drive(p, v); };
      return got;
    };
    it('moves a track\'s volume and pan along their lines, and gives them back after a stop', () => {
      sync(mixTrack(putLine(putLine(song, id, { module: MIX, param: 'vol' }, [[0, 0], [4, 2]]), id, { module: MIX, param: 'pan' }, [[0, -1]]), id, { vol: 0.8 }));
      const got = strip();
      engine.transport.play();
      run(2.05);
      expect(engine.automation.heard(engineId(id, MIX), 'vol')).toBeCloseTo(1, 1);
      expect(got.vol).toBeCloseTo(1, 1);
      expect(got.pan).toBe(-1);
      engine.transport.stop();
      run(4);
      expect(got.vol).toBeUndefined();
      expect(engine.automation.heard(engineId(id, MIX), 'vol')).toBeUndefined();
    });
    it('moves the master volume along its line', () => {
      sync(putLine(song, '', { module: MASTER, param: 'vol' }, [[0, 1], [4, 0]]));
      engine.transport.play();
      run(2.05);
      expect(engine.automation.heard(MASTER, 'vol')).toBeCloseTo(0.5, 1);
    });
    it('lets the hand take a slider off its line while the song plays', () => {
      sync(putLine(song, id, { module: MIX, param: 'vol' }, [[0, 0], [4, 2]]));
      engine.transport.play();
      run(1);
      engine.automation.take(engineId(id, MIX), 'vol');
      expect(engine.automation.offLine).toBe(1);
      sync(mixTrack(song, id, { vol: 0.4 }));
      run(1);
      expect(engine.automation.heard(engineId(id, MIX), 'vol')).toBeUndefined();
    });
  });

  it('moves the knobs that a SCENES module stores along a line on its Morph', () => {
    edit(p => {
      const sc = { ...p, modules: [...p.modules, { id: 'sc', type: 'scenes' as const, params: { a: 1, b: 2, morph: 0 } }] };
      const two = storeScene(setKnob(storeScene(setKnob(sc, 'vcf', 'cutoff', 200), 'sc', 1), 'vcf', 'cutoff', 5000), 'sc', 2);
      return withLine(setKnob(two, 'vcf', 'cutoff', 800), 'sc', 'morph', [[0, 0], [4, 1]]);
    });
    expect(heard('cutoff', 'vcf')).toBe(800);
    engine.transport.play();
    run(5.1);
    expect(heard('cutoff', 'vcf')).toBe(5000);
    engine.transport.stop();
    run(4);
    expect(heard('cutoff', 'vcf')).toBe(800);
  });
});
