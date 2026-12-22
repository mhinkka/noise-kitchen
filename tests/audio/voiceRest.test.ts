// The engine stops computing voices that have died away, and wakes them with the note.
import { beforeAll, describe, expect, it } from 'vitest';
import { build } from '../../src/presetKit';
import type { Engine as EngineType } from '../../src/audio/Engine';
import type { KeysAudio } from '../../src/modules/keys';
import { installFakeAudio, type FakeContext } from './fakeAudio';

let Engine: typeof EngineType;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
});

const WIRES = 'keys.pv>vco.voct vco.saw>vca.in keys.pg>env.gate env.env>vca.cv vca.out>out.l';
const patch = (wires = WIRES, env = {}) => build([['keys', 'keys'], ['vco', 'vco'], ['env', 'adsr', { a: 0.01, d: 0.1, s: 0.5, r: 0.5, ...env }], ['vca', 'vca'], ['out', 'audio'], ['scope', 'scope']], wires);

/** An engine playing a patch, its clock, and which voices of VCO rest. */
function playing(p = patch()) {
  const engine = new Engine();
  engine.sync(p);
  const mods = (engine as unknown as { mods: Map<string, { resting: boolean[] }> }).mods;
  const at = (t: number) => { (engine.ctx as unknown as FakeContext).currentTime = t; engine.tick(); };
  return { engine, at, keys: engine.get<KeysAudio>('keys')!, resting: () => mods.get('vco')!.resting.filter(Boolean).length };
}

describe('VoiceRest', () => {
  it('rests every voice before the first note, wakes one with its note, and rests it when it has died away', () => {
    const { at, keys, resting } = playing();
    expect(resting()).toBe(4);
    at(1);
    keys.noteOn(60);
    expect(resting()).toBe(3); // at once, without waiting for the next tick
    at(60);
    expect(resting()).toBe(3); // a held note
    keys.noteOff(60);
    at(61);
    expect(resting()).toBe(3); // still fading
    at(61.6);
    expect(resting()).toBe(4);
  });

  it('says which share of the voices is awake, as the CPU meter shows', () => {
    const { engine, at, keys } = playing();
    expect(engine.awake()).toBe(0);
    at(1);
    keys.noteOn(60);
    const one = engine.awake();
    expect(one).toBeCloseTo(0.25);
    keys.noteOn(64);
    expect(engine.awake()).toBeCloseTo(0.5);
    keys.noteOff(60);
    keys.noteOff(64);
    at(3);
    expect(engine.awake()).toBe(0);
    const heavy = new Engine();
    heavy.neverRest();
    heavy.sync(patch());
    expect(heavy.awake()).toBe(1);
  });

  it('stays awake for a note that is due a little later', () => {
    const { at, keys, resting } = playing();
    at(1);
    keys.noteOn(60, 0.8, 1.1, 'track');
    at(1.05);
    expect(resting()).toBe(3);
  });

  it('rests under a held key once the envelope has decayed to nothing', () => {
    const { at, keys, resting } = playing(patch(WIRES, { s: 0 }));
    keys.noteOn(60);
    at(0.3);
    expect(resting()).toBe(3);
    at(0.5);
    expect(resting()).toBe(4);
  });

  it('computes every voice when it is told never to rest', () => {
    const engine = new Engine();
    engine.neverRest();
    engine.sync(patch());
    engine.tick();
    expect((engine as unknown as { mods: Map<string, { resting: boolean[] }> }).mods.get('vco')!.resting.some(Boolean)).toBe(false);
  });

  it('wakes voices at once when a new cable lets them be heard', () => {
    const { engine, resting } = playing();
    engine.sync(patch(WIRES + ' vco.sin>scope.ch1'));
    expect(resting()).toBe(0);
  });
});
