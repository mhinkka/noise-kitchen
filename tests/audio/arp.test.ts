// ARP in a rack: the notes it plays of a chord on a track, in time with the song, and by itself when keys are played.
import { beforeAll, describe, expect, it } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import { Engine } from '../../src/audio/Engine';
import type { KeysAudio } from '../../src/modules/keys';
import { engineId, makeClip, putClip, setTempo, songFromPatch, type Note, type Song } from '../../src/core/song';
import { build } from '../../src/presetKit';

beforeAll(() => installFakeAudio());

const chord = (start: number, length: number, ...pitches: number[]): Note[] => pitches.map(pitch => ({ pitch, start, length, vel: 1 }));

/** KEYS into ARP on a track of a song at 60 bpm, so that a beat is a second. */
function rack(params: Record<string, number>, notes: Note[] = [], more: Partial<Song> = {}) {
  let s: Song = { ...setTempo(songFromPatch(build([['keys', 'keys'], ['arp', 'arp', { rate: 1, len: 0.5, bpm: 60, ...params }], ['env', 'adsr']], 'keys.pv>arp.pv keys.pg>arp.pg arp.gate>env.gate')), 60), ...more };
  if (notes.length) s = putClip(s, s.tracks[0].id, makeClip(0, 8, notes));
  const engine = new Engine();
  engine.syncSong(s);
  const id = (m: string) => engineId(s.tracks[0].id, m), arp = engine.get(id('arp'))!, ctx = engine.ctx as unknown as FakeContext;
  const played: [semis: number, t: number][] = [];
  let ends = 0;
  Object.defineProperty(arp.outputNode('voct')!, 'offset', { value: { setValueAtTime: (v: number, t: number) => played.push([Math.round(v * 12), Math.round(t * 1000) / 1000]), cancelScheduledValues() { /* nothing */ } } });
  const emit = engine.emitGate.bind(engine);
  engine.emitGate = (m, p, on, t, v) => { if (m === id('arp') && !on) ends = t; emit(m, p, on, t, v); };
  const run = (seconds: number) => { for (const end = ctx.currentTime + seconds; ctx.currentTime < end - 1e-9; ctx.currentTime += 0.025) engine.tick(); };
  return { engine, run, played, keys: engine.get(id('keys')) as unknown as KeysAudio, ends: () => ends };
}

describe('ARP', () => {
  it('plays the chords of a track in time with the song, each from its first note', () => {
    const { engine, run, played } = rack({}, [...chord(0, 2, 64, 60, 67), ...chord(2, 1, 62, 65)]);
    engine.transport.play();
    run(4.5);
    const from = played[0][1];
    expect(played.map(p => p[0])).toEqual([0, 4, 7, 0, 2, 5]);
    expect(played.map(p => Math.round((p[1] - from) * 1000) / 1000)).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
  });

  it('swings with the song', () => {
    const { engine, run, played } = rack({ rate: 3 }, chord(0, 1, 60), { swing: { unit: 0.25, share: 0.6 } });
    engine.transport.play();
    run(1.5);
    expect(played.map(p => Math.round((p[1] - played[0][1]) * 1000) / 1000)).toEqual([0, 0.3, 0.5, 0.8]);
  });

  it('starts at once with a key played live, and stops when it is let go', () => {
    const { run, played, keys, ends } = rack({ oct: 2 });
    run(1);
    keys.noteOn(60);
    expect(played).toEqual([[0, 1]]);
    run(1.2);
    expect(played).toEqual([[0, 1], [12, 1.5], [0, 2]]);
    keys.noteOff(60);
    run(2);
    expect(played).toHaveLength(3);
    expect(ends()).toBeLessThan(2.51);
  });

  it('goes on by itself with Hold, but not when the song that held the chord stops', () => {
    const live = rack({ hold: 1 });
    live.run(0.5);
    live.keys.noteOn(60);
    live.run(0.1);
    live.keys.noteOff(60);
    live.run(2);
    expect(live.played.length).toBeGreaterThan(3);
    const { engine, run, played, keys } = rack({ hold: 1 }, chord(0, 1, 60));
    engine.transport.play();
    run(2);
    engine.transport.stop();
    run(0.5);
    const n = played.length;
    expect(n).toBeGreaterThan(2);
    run(2);
    expect(played).toHaveLength(n);
    keys.noteOn(62);
    expect(played[n][0]).toBe(2);
  });
});
