// Groups on the running engine: the strip of a track in one plays into the group's, and back into the output once it is out.
import { beforeAll, describe, expect, it } from 'vitest';
import { installFakeAudio } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import { ungroup } from '../../src/core/groups';
import { makeGroup } from '../../src/core/groupTrack';
import { songFromPatch, updateInstrument } from '../../src/core/song';

let Engine: typeof EngineType;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
});

describe('groups', () => {
  it('take the sound of their tracks to RETURN, or without one to their volume', () => {
    const engine = new Engine(), s = makeGroup(songFromPatch(voicePatch()), songFromPatch(voicePatch()).tracks[0].id);
    expect(s.tracks).toHaveLength(1); // no such track
    const alone = songFromPatch(voicePatch()), grouped = makeGroup(alone, alone.tracks[0].id), [g, t] = grouped.tracks.map(x => x.id);
    type Strip = { out: unknown; speakers: unknown; sendReturn(): unknown };
    const strip = (id: string) => (engine as unknown as { buses: Map<string, Strip> }).buses.get(id)!;
    engine.syncSong(grouped);
    expect(strip(t).out).toBe(strip(g).sendReturn());
    expect(strip(g).out).toBe(engine.speakers);
    engine.syncSong(updateInstrument(grouped, g, () => ({ modules: [], cables: [] })));
    expect(strip(t).out).toBe(strip(g).speakers);
    engine.syncSong(ungroup(grouped, g));
    expect(strip(t).out).toBe(engine.speakers);
  });
});
