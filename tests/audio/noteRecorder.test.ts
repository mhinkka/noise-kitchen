// Recording: where played notes end up in the song, the count-in and the metronome, and that only what is
// played live on the armed track counts.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import { NoteRecorder, type Recorded, type RecordedLane } from '../../src/audio/noteRecorder';
import { TrackPlayer } from '../../src/audio/trackPlayer';
import { Transport } from '../../src/audio/transport';
import { addScene, putSlot } from '../../src/core/launchGrid';
import { makeClip, setTempo, songEnginePatch, songFromPatch, type Song } from '../../src/core/song';

/** A song at 60 bpm, so a beat is a second. */
const song = (more: Partial<Song> = {}): Song => ({ ...setTempo(songFromPatch(voicePatch()), 60), ...more });

describe('NoteRecorder', () => {
  let now: number, delay: number, out: Recorded[];
  let transport: Transport, recorder: NoteRecorder, track: string;
  const run = (t: number) => { for (; now < t - 1e-9; now += 0.025) { transport.advance(now); recorder.advance(); } };
  /** Plays a key on the armed track from time a to b, with the clock running. */
  const press = (pitch: number, a: number, b: number) => {
    run(a); recorder.played(`${track}|keys`, pitch, 0.5, a);
    run(b); recorder.played(`${track}|keys`, pitch, 0, b);
    run(b + 0.05); // notes are handed on by the clock
  };
  /** The notes so far, as pitch@start+length. */
  const notes = () => out.flatMap(r => r.notes.map(n => `${n.pitch}@${n.start.toFixed(2)}+${n.length.toFixed(2)}`));
  const load = (s: Song) => { track = s.tracks[0].id; transport.setSong(s, songEnginePatch(s)); recorder.arm(track); };
  const start = (countIn = 0) => { recorder.start(); transport.play(countIn); };

  beforeEach(() => {
    now = 0; delay = 0; out = [];
    transport = new Transport({ now: () => now, receiver: () => undefined });
    recorder = new NoteRecorder({ now: () => now, delay: () => delay }, transport);
    recorder.onNotes(r => void out.push(r));
    load(song());
  });

  it('records the wheels as points in beats of the song, a wheel moved in the count-in from the first beat', () => {
    const lanes: RecordedLane[] = [];
    recorder.onLanes(r => void lanes.push(r));
    start(1);
    run(0.5); recorder.wheel(`${track}|keys`, 'bend', 1, 0.5);
    run(1.5); recorder.wheel(`${track}|keys`, 'bend', 2, 1.5);
    recorder.wheel(`${track}|midicv`, 'bend', 2, 1.501); // the same move, heard twice
    recorder.wheel(`${track}|keys`, 'bend', 2.5, 1.505); // too close to keep both
    recorder.wheel(`other|keys`, 'mod', 1, 1.6); // not the armed track
    run(1.6);
    const points = lanes.flatMap(r => r.points.map(([b, v]) => [Math.round(b * 100) / 100, v]));
    expect(points).toEqual([[0, 1], [0.45, 2.5]]); // the first beat comes at 1.05 s, after one beat counted in
    expect(lanes.every(r => r.kind === 'bend' && r.trackId === track && r.take === 1)).toBe(true);
    expect(lanes[1].from).toBeGreaterThan(lanes[0].points[0][0]); // each batch writes on from the one before
  });

  it('tells in which round of a loop each note was played, a late one and one meant for the next round too', () => {
    load(song({ loop: { start: 0, end: 4 } }));
    recorder.setGrid(1);
    start();
    press(60, 1.05, 1.5);
    press(61, 3.95, 4.02); // just ahead of the second round, whose first beat it is
    press(62, 4.8, 5.3);
    press(63, 6.05, 9.5); // let go in the third round
    press(64, 10.05, 10.5);
    recorder.stop();
    expect(out.flatMap(r => r.notes.map((n, i) => [n.pitch, r.rounds[i]]))).toEqual([[60, 0], [61, 1], [62, 1], [63, 1], [64, 2]]);
    expect(recorder.round).toBe(2);
  });

  it('places notes in beats of the song, the first of which comes a moment after Play', () => {
    start();
    press(60, 1.05, 1.55);
    expect(notes()).toEqual(['60@1.00+0.50']);
    expect(out[0]).toMatchObject({ trackId: track, take: 1 });
    expect(out[0].notes[0].vel).toBe(0.5);
  });

  it('writes what was played with the swing of the song straight, unless it is on a grid of triplets', () => {
    load(song({ swing: { unit: 0.5, share: 2 / 3 } }));
    start();
    press(60, 1.05 + 2 / 3, 2.05);
    recorder.setGrid(1 / 3);
    press(62, 2.05 + 1 / 3, 2.05 + 2 / 3);
    expect(notes()).toEqual(['60@1.50+0.50', '62@2.33+0.33']);
  });

  describe('recording a stretch of the song', () => {
    const BOUNDS = { from: 2, to: 4 };

    it('takes only what is played in it, and ends by itself while the song plays on', () => {
      recorder.start(BOUNDS);
      transport.play();
      press(60, 1.05, 1.5); // before it: beat 1
      expect(recorder.placeNow()).toBeUndefined();
      press(62, 2, 2.3); // a hair early for its first beat
      press(64, 2.55, 6); // held past its end
      expect(notes()).toEqual(['62@2.00+0.30', '64@2.50+1.50']);
      expect([recorder.state().recording, transport.playing]).toEqual([false, true]);
    });

    it('lets a note be half a step early on a grid', () => {
      recorder.setGrid(1);
      recorder.start(BOUNDS);
      transport.play();
      press(60, 1.65, 1.95);
      run(2.2); // written once the song has passed it
      expect(notes()).toEqual(['60@2.00+0.30']);
    });

    it('goes on for as long as a loop comes back to it', () => {
      load(song({ loop: { start: 2, end: 4 } }));
      transport.seek(0); // with a run-up
      recorder.start(BOUNDS);
      transport.play();
      press(60, 2.05, 2.55);
      press(62, 4.55, 5.05); // the second round
      expect(notes()).toEqual(['60@2.00+0.50', '62@2.50+0.50']);
      expect(recorder.state().recording).toBe(true);
    });
  });

  it('makes up for the delay of the speakers', () => {
    delay = 0.1;
    start();
    press(60, 1.15, 1.65);
    expect(notes()).toEqual(['60@1.00+0.50']);
  });

  it('records only the armed track, and only while recording', () => {
    transport.play();
    press(60, 1.05, 1.5);
    recorder.start();
    recorder.played('other|keys', 62, 0.5, 1.5);
    recorder.played('other|keys', 62, 0, 1.6);
    run(1.7);
    expect(notes()).toEqual([]);
    press(64, 2.05, 2.55);
    expect(notes()).toEqual(['64@2.00+0.50']);
  });

  it('takes one key heard by two modules as one note', () => {
    start();
    run(1);
    for (const id of ['keys', 'midi']) recorder.played(`${track}|${id}`, 60, 0.5, 1.05);
    run(1.5);
    for (const id of ['keys', 'midi']) recorder.played(`${track}|${id}`, 60, 0, 1.55);
    run(1.6);
    expect(notes()).toEqual(['60@1.00+0.50']);
  });

  it('leaves out the count-in, but not a note played just ahead of the first beat', () => {
    start(4);
    run(0.1);
    expect(transport.countdown()).toBe(4);
    press(60, 1, 1.5);
    press(62, 3.9, 4.55);
    expect(notes()).toEqual(['62@0.00+0.50']);
    expect([transport.countdown(), transport.position()]).toEqual([0, expect.closeTo(0.55, 1)]);
  });

  it('ends a note where the loop goes round, and goes on recording in the next round', () => {
    load(song({ loop: { start: 0, end: 2 } }));
    start();
    press(60, 1.55, 2.55);
    press(62, 3.05, 3.55);
    expect(notes()).toEqual(['60@1.50+0.50', '62@1.00+0.50']);
  });

  it('hands on a note moved later by the grid only once the song has passed it, so that it is not heard twice', () => {
    recorder.setGrid(1);
    start();
    press(60, 1.6, 1.65); // beat 1.55 → 2
    expect(notes()).toEqual([]);
    run(2.1);
    expect(notes()).toEqual(['60@2.00+0.06']);
  });

  it('takes a note just ahead of the end of the loop to its start, after the loop has gone round', () => {
    load(song({ loop: { start: 0, end: 4 } }));
    recorder.setGrid(1);
    start();
    press(60, 3.8, 3.85);
    expect(notes()).toEqual([]);
    run(4.5);
    expect(notes()).toEqual(['60@0.00+0.06']);
  });

  it('ends with the song, with the notes still held, and tells its listeners', () => {
    const said: boolean[] = [];
    recorder.subscribe(() => void said.push(recorder.state().recording));
    start();
    run(1);
    recorder.played(`${track}|keys`, 60, 0.5, 1.05);
    run(2.05);
    transport.stop();
    expect(notes()).toEqual(['60@1.00+1.00']);
    expect(said).toEqual([true, false]);
  });

  it('ends when another track is armed, and counts the next recording as another take', () => {
    start();
    press(60, 1.05, 1.5);
    recorder.arm('other');
    expect(recorder.state()).toEqual({ armed: 'other', recording: false });
    recorder.arm(track);
    recorder.start();
    press(62, 2.05, 2.5);
    expect(out.map(r => r.take)).toEqual([1, 2]);
  });

  it('records only the beats of a passage, and ends with it', () => {
    const part = { from: 4, to: 6 };
    transport.playPassage(part);
    recorder.start(part);
    press(60, 0.02, 0.5);
    press(62, 1.05, 1.3);
    run(1.8);
    recorder.played(`${track}|keys`, 64, 0.5, 1.85); // still held at the end
    run(3);
    expect(notes()).toEqual(['60@4.00+0.45', '62@5.00+0.25', '64@5.80+0.20']);
    expect([recorder.state().recording, transport.position()]).toEqual([false, 0]);
    press(65, 3.1, 3.5);
    expect(notes()).toHaveLength(3);
  });

  it('keeps the grid inside the passage: early notes go to its start, and those meant for after it are left out', () => {
    load(song({ loop: { start: 0, end: 6 } }));
    recorder.setGrid(1);
    const part = { from: 4.5, to: 6 };
    transport.playPassage(part);
    recorder.start(part);
    press(60, 0.1, 0.3); // beat 4.55
    press(62, 1.45, 1.5); // beat 5.9, whose nearest line is 6
    run(3);
    expect(notes()).toEqual(['60@5.00+0.20']);
  });

  it('does not start without an armed track', () => {
    recorder.arm(null);
    recorder.start();
    expect(recorder.state().recording).toBe(false);
  });
});

describe('recording in the engine', () => {
  let Engine: typeof EngineType, FakeCtx: typeof FakeContext;
  beforeAll(async () => {
    installFakeAudio();
    ({ FakeContext: FakeCtx } = await import('./fakeAudio'));
    ({ Engine } = await import('../../src/audio/Engine'));
  });

  /** An engine playing a song, with its clock at a time. */
  const make = () => {
    const engine = new Engine(), s = song(), track = s.tracks[0].id, ctx = FakeCtx.made[FakeCtx.made.length - 1];
    engine.syncSong(s);
    const out: string[] = [];
    engine.recorder.onNotes(r => r.notes.forEach(n => out.push(`${n.pitch}@${n.start.toFixed(2)}`)));
    engine.recorder.arm(track);
    const run = (t: number) => { for (; ctx.currentTime < t - 1e-9; ctx.currentTime += 0.025) engine.tick(); };
    return { engine, track, ctx, out, run };
  };

  it('records the notes played live on a module, not those of the track or the piano roll', () => {
    const { engine, track, out, run } = make();
    const live = new TrackPlayer(engine, 'live'), preview = new TrackPlayer(engine, 'preview');
    engine.recorder.start();
    engine.transport.play();
    run(1.05);
    live.on(track, 60, 0.8);
    preview.on(track, 64, 0.8);
    run(1.5);
    live.allOff();
    preview.allOff();
    run(1.6);
    expect(out).toEqual(['60@1.00']);
  });

  it('holds a recorded note for as long as the sustain pedal does', () => {
    const { engine, track, run } = make();
    const lengths: number[] = [];
    engine.recorder.onNotes(r => r.notes.forEach(n => lengths.push(+n.length.toFixed(1))));
    const keys = engine.receivers(track)[0] as unknown as { noteOn(n: number): void; noteOff(n: number): void; sustain(on: boolean): void };
    engine.recorder.start();
    engine.transport.play();
    run(1.05);
    keys.noteOn(60);
    keys.sustain(true);
    run(1.3);
    keys.noteOff(60);
    run(3.05);
    expect(lengths).toEqual([]);
    keys.sustain(false);
    run(3.1);
    expect(lengths).toEqual([2]);
  });

  it('clicks for the count-in and every beat of a recording, and not for plain playing', () => {
    const { engine, ctx, run } = make();
    const clicks = () => ctx.nodes.filter(n => n.constructor.name === 'OscillatorNode' || n instanceof (globalThis as unknown as { OscillatorNode: new () => object }).OscillatorNode).length;
    const before = clicks();
    engine.transport.play();
    run(2);
    expect(clicks()).toBe(before);
    engine.transport.stop();
    run(2.1);
    engine.recorder.start();
    engine.transport.play(4);
    run(2.2);
    expect(clicks()).toBe(before + 4);
    run(8.2); // the count-in ends at about 6.15, so two beats and a little more have been scheduled
    expect(clicks()).toBe(before + 7);
  });

  it('clicks as well for a passage of the piano roll and for a clip of the grid', () => {
    const { engine, ctx, track, run } = make();
    const clicks = () => ctx.nodes.filter(n => n instanceof (globalThis as unknown as { OscillatorNode: new () => object }).OscillatorNode).length;
    const p = { from: 0, to: 2, loop: true };
    let before = clicks();
    engine.transport.playPassage(p, 4);
    engine.recorder.start(p);
    run(0.2);
    expect(clicks()).toBe(before + 4);
    run(8.2); // the count-in ends at about 4.05: two rounds of two beats, and the start of a third
    expect(clicks()).toBe(before + 9);
    engine.transport.stop();
    run(8.5);
    const s = addScene(song(), 'One', undefined, 'scene'), clip = makeClip(0, 4, []);
    engine.syncSong(putSlot({ ...s, tracks: s.tracks.map(t => ({ ...t, id: track })) }, track, 'scene', clip));
    before = clicks();
    engine.recorder.arm(track);
    engine.recorder.start({ from: 0, to: Infinity });
    engine.transport.launcher.clip(track, 'scene', 4);
    run(8.7);
    expect(clicks()).toBe(before + 4);
    run(14.8);
    expect(clicks()).toBeGreaterThanOrEqual(before + 6);
  });
});
