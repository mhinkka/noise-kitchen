// What is kept of live playing, with the metronome always on or without it, and the metronome running by itself.
import { beforeAll, describe, expect, it } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import { captured } from '../../src/core/capture';
import { setTempo, songFromPatch, type Song } from '../../src/core/song';

describe('the metronome always on', () => {
  let Engine: typeof EngineType, FakeCtx: typeof FakeContext;
  beforeAll(async () => {
    installFakeAudio();
    ({ FakeContext: FakeCtx } = await import('./fakeAudio'));
    ({ Engine } = await import('../../src/audio/Engine'));
  });

  const make = (more: Partial<Song> = {}) => {
    const engine = new Engine(), s: Song = { ...setTempo(songFromPatch(voicePatch()), 60), ...more }, ctx = FakeCtx.made[FakeCtx.made.length - 1];
    engine.syncSong(s);
    engine.setMetronome('always');
    engine.played.keep(true);
    const run = (t: number) => { for (; ctx.currentTime < t - 1e-9; ctx.currentTime += 0.025) engine.tick(); };
    const press = (pitch: number, a: number, b: number) => {
      run(a); engine.notePlayed(`${s.tracks[0].id}|keys`, pitch, 0.5, a);
      run(b); engine.notePlayed(`${s.tracks[0].id}|keys`, pitch, 0, b);
    };
    const oscillators = () => ctx.nodes.filter(n => n instanceof (globalThis as unknown as { OscillatorNode: new () => object }).OscillatorNode).length;
    const before = oscillators();
    const notes = () => captured(s, engine.played.played(), { grid: 0, from: 0 })?.song.tracks[0].clips.flatMap(c => c.notes.map(n => `${n.pitch}@${(c.start + n.start).toFixed(1)}+${n.length.toFixed(1)}`));
    return { engine, track: s.tracks[0].id, ctx, run, press, notes, clicks: () => oscillators() - before };
  };

  it('clicks while the song stands still, and goes on with the song', () => {
    const { engine, run, clicks } = make();
    run(4.05); // beats at 0.1, 1.1, 2.1, 3.1, and 4.1 is scheduled
    expect(clicks()).toBe(5);
    engine.setMetronome('recording');
    run(6);
    expect(clicks()).toBe(5);
    engine.setMetronome('always');
    engine.transport.play();
    run(8); // the song starts at 6.05
    expect(clicks()).toBe(8);
  });

  it('keeps what is played, as beats of its own while the song stands still, and of the song while it plays', () => {
    const { engine, press, run, notes } = make();
    expect(engine.played.ready()).toBe(false);
    press(60, 1.1, 1.6);
    expect(engine.played.ready()).toBe(true);
    expect(notes()).toEqual(['60@1.0+0.5']);
    run(2);
    engine.transport.play(); // from 2.05
    press(62, 4.05, 4.55);
    expect(notes()).toEqual(['62@2.0+0.5']); // another run, so another take
    engine.played.clear();
    expect([engine.played.ready(), notes()]).toEqual([false, undefined]);
  });

  it('counts a held note up to now, and one heard by two modules once', () => {
    const { engine, track, run, notes } = make();
    run(1.1);
    for (const id of ['keys', 'midi']) engine.notePlayed(`${track}|${id}`, 60, 0.5, 1.1);
    run(3.1);
    expect(notes()).toEqual(['60@1.0+2.0']);
  });

  it('keeps nothing during a recording, nor while it is not to', () => {
    const { engine, track, press, run } = make();
    engine.recorder.arm(track);
    engine.recorder.start();
    engine.transport.play();
    run(1);
    press(60, 1.1, 1.6);
    expect(engine.played.ready()).toBe(false);
    engine.transport.stop();
    engine.played.keep(false);
    run(2);
    press(60, 2.1, 2.6);
    expect(engine.played.ready()).toBe(false);
  });

  it('counts from the first note while the song stands still without the metronome, and anew after a pause', () => {
    const { engine, press, run, notes, clicks } = make();
    engine.setMetronome('recording');
    run(0.2);
    const before = clicks();
    press(60, 1.3, 1.8);
    press(62, 2.3, 2.8);
    expect(notes()).toEqual(['60@0.0+0.5', '62@1.0+0.5']);
    // Over two bars later: another take, which begins with a bar too
    press(64, 11.6, 12.1);
    expect([notes(), clicks()]).toEqual([['64@0.0+0.5'], before]);
  });

  it('counts two bars in with a high click on each', () => {
    const { engine, run } = make(), g = globalThis as unknown as { OscillatorNode: new (ctx: unknown) => object }, Plain = g.OscillatorNode, pitches: number[] = [];
    g.OscillatorNode = class extends Plain { constructor(ctx: unknown, o?: { frequency: number }) { super(ctx); pitches.push(o!.frequency); } };
    engine.setMetronome('recording');
    engine.transport.play(8);
    run(0.2);
    g.OscillatorNode = Plain;
    expect(pitches.map(f => f > 1200)).toEqual([true, false, false, false, true, false, false, false]);
  });
});
