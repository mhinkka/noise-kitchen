// The recordings of frozen tracks: when they are made, made anew and let go of, how they are kept, and how they play with the song.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeBuffer, FakeContext, installFakeAudio, type FakeNode } from './fakeAudio';
import { FrozenPlayer, type FrozenSound } from '../../src/audio/frozenPlayer';
import { FrozenStore, type KeptSound } from '../../src/audio/frozenStore';
import { FrozenTracks, type FrozenParts } from '../../src/audio/frozenTracks';
import { Transport } from '../../src/audio/transport';
import { freezeTrack } from '../../src/core/freeze';
import { loopSong, makeClip, putClip, setTempo, songEnginePatch, songFromPatch, type Song } from '../../src/core/song';
import { voicePatch } from '../fixtures';

beforeEach(() => { installFakeAudio(); vi.stubGlobal('AudioBuffer', FakeBuffer); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** A song at 60 bpm, so a beat is a second, of 8 beats, with its first track frozen. */
const made = (): Song => {
  const s = setTempo(songFromPatch(voicePatch()), 60), id = s.tracks[0].id;
  return freezeTrack(putClip(s, id, makeClip(0, 8, [{ pitch: 60, start: 0, length: 1, vel: 1 }])), id, true);
};
/** Values kept in memory, as KeptValues keeps them. */
const memory = () => {
  const all = new Map<string, unknown>();
  return { all, get: async (n: string) => all.get(n), put: async (n: string, v: unknown) => void all.set(n, v), names: async () => [...all.keys()], forget: async (ns: readonly string[]) => ns.forEach(n => all.delete(n)) };
};
const loud = () => ({ rate: 100, channels: [new Float32Array(800).fill(0.5)] });

describe('FrozenTracks', () => {
  const maker = (render: FrozenParts['render'] = async () => loud(), store = new FrozenStore(memory())) => {
    const r = vi.fn(render);
    return { r, tracks: new FrozenTracks({ render: r, store, version: 'v1' }) };
  };

  it('records a track just frozen at once, and again once it is left alone after changes', async () => {
    const { r, tracks } = maker(), s = made(), id = s.tracks[0].id;
    tracks.want(s);
    expect([tracks.stateOf(id), tracks.soundsFor(s).size]).toEqual(['making', 0]);
    await vi.advanceTimersByTimeAsync(1);
    expect([tracks.stateOf(id), tracks.soundsFor(s).size]).toEqual(['ready', 1]);
    for (const bpm of [70, 80, 90]) { tracks.want(setTempo(s, bpm)); await vi.advanceTimersByTimeAsync(500); }
    // The old sound is not played for the changed song
    expect([r.mock.calls.length, tracks.soundsFor(setTempo(s, 90)).size]).toEqual([1, 0]);
    await vi.advanceTimersByTimeAsync(2000);
    expect([r.mock.calls.length, r.mock.calls[1][0].song.bpm, tracks.soundsFor(setTempo(s, 90)).size]).toEqual([2, 90, 1]);
  });

  it('gives up a recording nobody needs any more, and tells of one that failed', async () => {
    let cancelled = () => false;
    const { tracks } = maker((_p, _on, c) => { cancelled = c; return new Promise(() => { /* never */ }); }), s = made(), id = s.tracks[0].id;
    tracks.want(s);
    await vi.advanceTimersByTimeAsync(1);
    expect(cancelled()).toBe(false);
    tracks.want(freezeTrack(s, id, false));
    expect([cancelled(), tracks.stateOf(id)]).toEqual([true, null]);
    const broken = maker(() => Promise.reject(new Error('no')));
    broken.tracks.want(s);
    await vi.advanceTimersByTimeAsync(1);
    expect([broken.tracks.stateOf(id), broken.r.mock.calls.length]).toEqual(['failed', 1]);
  });

  it('shares a recording between tracks that are the same, and finds it kept after a reload, unless its samples changed', async () => {
    const kept = memory(), first = maker(undefined, new FrozenStore(kept)), s = made(), t = s.tracks[0];
    const twice = { ...s, tracks: [t, { ...t, id: 'twin' }] };
    first.tracks.want(twice);
    await vi.advanceTimersByTimeAsync(1);
    expect([first.r.mock.calls.length, first.tracks.soundsFor(twice).size]).toEqual([1, 2]);
    const again = maker(undefined, new FrozenStore(kept));
    again.tracks.want(s);
    await vi.advanceTimersByTimeAsync(1);
    expect([again.r.mock.calls.length, again.tracks.soundsFor(s).size]).toEqual([0, 1]);
    again.tracks.samplesChanged(new Set(['smp-other']));
    expect(again.tracks.soundsFor(s).size).toBe(1);
  });
});

describe('FrozenStore', () => {
  it('lets go of what was used longest ago where there is too much, and never fails', async () => {
    const kept = memory(), store = new FrozenStore(kept, 1000), sound = (): KeptSound => ({ rate: 1, pieces: [{ at: 0, channels: [new Float32Array(100)] }] });
    await store.put('a', sound());
    await store.put('b', sound());
    await store.get('a');
    await store.put('c', sound());
    expect([...kept.all.keys()].sort()).toEqual(['a', 'c', 'list']);
    await store.forget(['a']);
    expect(await store.get('a')).toBeNull();
    const none = new FrozenStore({ get: () => Promise.reject(new Error()), put: () => Promise.reject(new Error()), names: () => Promise.reject(new Error()), forget: () => Promise.reject(new Error()) });
    await none.put('a', sound());
    expect(await none.get('a')).toBeNull();
  });
});

describe('frozen tracks on the transport', () => {
  let now: number, log: string[], transport: Transport;
  const run = (t: number) => { for (; now < t - 1e-9; now += 0.025) transport.advance(now); };
  beforeEach(() => {
    now = 0; log = [];
    transport = new Transport({ now: () => now, receiver: () => undefined, frozen: { follow: (_id, at, when) => void log.push((when - at).toFixed(3)), stopAll: () => void log.push('stop') } });
  });
  const load = (s: Song) => transport.setSong(s, songEnginePatch(s, new Set([s.tracks[0].id])), new Set([s.tracks[0].id]));
  /** The different places, in order, the recording began at. */
  const places = () => log.filter((x, i) => x !== log[i - 1]);

  it('tells at every stretch the same place, another after a loop, and lets the end of the song ring', () => {
    const s = made();
    load(s);
    transport.play();
    run(8.5);
    expect(transport.playing).toBe(false);
    expect(places()).toEqual(['0.050']);
    log = [];
    now = 0;
    transport.seek(0);
    load(loopSong(s, 2, 4));
    transport.play();
    run(5);
    transport.stop();
    // The loop goes round after 4 s: the recording then plays from 2 s on
    expect(places().slice(-3)).toEqual(['0.050', '2.050', 'stop']);
  });

  it('starts at once where the song is when a track is frozen while it plays', () => {
    const s = made();
    transport.setSong(s, songEnginePatch(s));
    transport.play();
    run(2);
    expect(log).toEqual([]);
    load(s);
    expect(log).toEqual(['0.050']);
  });
});

describe('FrozenPlayer', () => {
  it('plays each piece at its time, goes on while the song does, and starts anew where it jumps', () => {
    const ctx = new FakeContext(), into = {} as AudioNode, player = new FrozenPlayer({ ctxOf: () => ctx as unknown as BaseAudioContext, into: () => into });
    const buffer = new FakeBuffer({ length: 200, sampleRate: 100 }) as unknown as AudioBuffer, sound: FrozenSound = { bytes: 0, pieces: [{ at: 0, buffer }, { at: 5, buffer }] };
    const sources = () => ctx.nodes.filter((n: FakeNode) => n.started);
    player.set(new Map([['t', sound]]));
    player.follow('t', 0, 1);
    for (const at of [0.1, 0.5, 3]) player.follow('t', at, 1 + at);
    expect(sources().length).toBe(2);
    player.follow('t', 4, 9); // the first piece is over there
    expect([sources().length, sources().filter(n => n.stopped).length]).toEqual([3, 2]);
    player.set(new Map());
    expect(sources().every(n => n.stopped)).toBe(true);
    player.follow('t', 4, 9);
    expect(sources().length).toBe(3);
  });
});
