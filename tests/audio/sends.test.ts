// Sends on the running engine: each strip sends to the effect tracks it names, and RETURN listens to its own strip.
import { beforeAll, describe, expect, it } from 'vitest';
import { installFakeAudio } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import { setSend } from '../../src/core/sends';
import { addTrack, engineId, removeTrack, songFromPatch } from '../../src/core/song';
import { build } from '../../src/presetKit';

let Engine: typeof EngineType;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
});

const hall = () => build([['ret', 'return'], ['rev', 'plate'], ['out', 'audio']], 'ret.l>rev.l ret.r>rev.r rev.l>out.l rev.r>out.r');

describe('sends', () => {
  it('wires a send to the effect track, changes its level, and takes it away', () => {
    const engine = new Engine();
    let s = addTrack(songFromPatch(voicePatch()), hall());
    const [a, fx] = s.tracks.map(t => t.id);
    type Strip = { sending: Map<string, { gain: { gain: unknown } }> };
    const strip = (id: string) => (engine as unknown as { buses: Map<string, Strip> }).buses.get(id)!;
    s = setSend(s, a, fx, 0.5);
    engine.syncSong(s);
    expect([...strip(a).sending.keys()]).toEqual([fx]);
    expect(strip(fx).sending.size).toBe(0);
    const node = strip(a).sending.get(fx);
    engine.syncSong(setSend(s, a, fx, 0.2));
    expect(strip(a).sending.get(fx)).toBe(node); // the same send, gliding to its new level
    engine.syncSong(removeTrack(s, fx));
    expect(strip(a).sending.size).toBe(0);
  });

  it('gives RETURN the sound sent to its own track', () => {
    const engine = new Engine();
    const s = addTrack(songFromPatch(voicePatch()), hall()), fx = s.tracks[1].id;
    engine.syncSong(s);
    const id = s.tracks[1].instrument.modules.find(m => m.type === 'return')!.id;
    const ret = engine.get(engineId(fx, id)) as unknown as { inTrack(): boolean };
    expect(ret.inTrack()).toBe(true);
  });
});
