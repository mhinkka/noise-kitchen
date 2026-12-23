// Playing a song: many instruments on one engine, each into its own track's channel strip.
import { beforeAll, describe, expect, it } from 'vitest';
import { FakeNode, installFakeAudio, type FakeContext, renewed } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import { addTrack, engineId, moveTrack, removeTrack, songFromPatch, type Song } from '../../src/core/song';

let Engine: typeof EngineType;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
});

/** An engine playing two tracks with the same instrument. */
function playing() {
  const engine = new Engine(), song = addTrack(songFromPatch(voicePatch()), voicePatch());
  engine.syncSong(song);
  return { engine, song };
}

/** The AUDIO module of track i as the engine runs it. */
const audioOf = (engine: EngineType, s: Song, i: number) =>
  engine.get(engineId(s.tracks[i].id, s.tracks[i].instrument.modules.find(m => m.type === 'audio')!.id))!;

/** What a module sees as its speakers. */
const speakersOf = (m: unknown) => (m as { host: { speakers: FakeNode } }).host.speakers;

/** Whether sound put into node reaches the limiter. */
function reaches(node: unknown, limiter: unknown): boolean {
  return node === limiter || (node instanceof FakeNode && !node.disconnected && node.connections.some(n => reaches(n, limiter)));
}

describe('Engine.syncSong', () => {
  it('runs every track, each into a strip of its own that leads to the limiter', () => {
    const { engine, song } = playing();
    const [a, b] = [0, 1].map(i => speakersOf(audioOf(engine, song, i)));
    expect(a).not.toBe(b);
    for (const s of [a, b]) {
      expect(s).not.toBe(engine.speakers);
      expect(reaches(s, engine.speakers)).toBe(true);
      expect((engine.ctx as unknown as FakeContext).nodes.some(n => n.connections.includes(s))).toBe(true); // its AUDIO plays into it
    }
  });

  it('keeps the modules and strips running when a track is changed, moved, or another goes', () => {
    const { engine, song } = playing(), b = audioOf(engine, song, 1), strip = speakersOf(b);
    const id = song.tracks[1].id;
    const louder = { ...song, tracks: song.tracks.map(t => ({ ...t, vol: 0.3, pan: 1, mute: true })) };
    for (const s of [louder, moveTrack(louder, id, 0), removeTrack(song, song.tracks[0].id)]) {
      engine.syncSong(s);
      expect(audioOf(engine, s, s.tracks.findIndex(t => t.id === id))).toBe(b);
      expect(speakersOf(b)).toBe(strip);
    }
  });

  it('lets one track be heard alone while a passage of it plays, even a muted one, and then mixes as before', () => {
    const { engine, song } = playing(), [a, b] = song.tracks.map(t => t.id);
    const mixed = { ...song, tracks: song.tracks.map(t => (t.id === a ? { ...t, mute: true } : t)) };
    engine.syncSong(mixed);
    const gains = () => {
      const levels = (engine as unknown as { levels: { id: string; gain: number }[] }).levels;
      return [a, b].map(id => levels.find(l => l.id === id)!.gain > 0);
    };
    expect(gains()).toEqual([false, true]);
    engine.transport.playPassage({ from: 0, to: 4, only: a });
    expect(gains()).toEqual([true, false]);
    engine.syncSong({ ...mixed, bpm: 90 }); // a change of the song meanwhile
    expect(gains()).toEqual([true, false]);
    engine.transport.changePassage({ only: undefined });
    expect(gains()).toEqual([false, true]);
    engine.transport.changePassage({ only: a });
    engine.transport.stop();
    expect(gains()).toEqual([false, true]);
  });

  it('takes a removed track out of the sound, strip and all', () => {
    const { engine, song } = playing(), strip = speakersOf(audioOf(engine, song, 0));
    engine.syncSong(removeTrack(song, song.tracks[0].id));
    expect(audioOf(engine, song, 0)).toBeUndefined();
    expect(strip.disconnected).toBe(true);
  });

  it('stops computing a track switched off, and plays it again when switched on', () => {
    const { engine, song } = playing();
    engine.syncSong({ ...song, tracks: song.tracks.map((t, i) => (i ? t : { ...t, off: true })) });
    expect([audioOf(engine, song, 0), audioOf(engine, song, 1)].map(Boolean)).toEqual([false, true]);
    engine.syncSong(song);
    expect(reaches(speakersOf(audioOf(engine, song, 0)), engine.speakers)).toBe(true);
  });

  it('builds the tracks and their strips again on a new context when the audio restarts', async () => {
    const { engine, song } = playing(), before = speakersOf(audioOf(engine, song, 0));
    await renewed(engine);
    const after = speakersOf(audioOf(engine, song, 0));
    expect(after).not.toBe(before);
    expect(before.disconnected).toBe(true);
    expect(after.context).toBe((engine.speakers as unknown as FakeNode).context);
    expect(reaches(after, engine.speakers)).toBe(true);
  });

  it('plays a single rack straight into the limiter, as before', () => {
    const engine = new Engine();
    engine.sync(voicePatch());
    expect(speakersOf(engine.get('out'))).toBe(engine.speakers);
  });
});
