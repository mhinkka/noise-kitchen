// Recording knobs on the running engine: what is turned while the song records comes out as movements, and is heard meanwhile.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFakeAudio } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import type { Movement } from '../../src/audio/knobRecorder';
import { lineAt, withLine, type Line } from '../../src/core/automation';
import { param } from '../../src/core/params';
import { recordLine } from '../../src/core/recordedLine';
import { setKnob } from '../../src/core/scenes';
import { engineId, makeClip, putClip, setTempo, songFromPatch, updateInstrument, type Song } from '../../src/core/song';
import { trackLines } from '../../src/core/trackLines';

let Engine: typeof EngineType;
beforeAll(async () => {
  installFakeAudio();
  ({ Engine } = await import('../../src/audio/Engine'));
});

const LEVEL = param('level', 'Level', 0, 1, 0.8), fixed = param('level', 'Level', 0, 1, 0.8, { noauto: true });

describe('KnobRecorder', () => {
  let engine: EngineType, song: Song, id: string, out: Movement[], writes: boolean;
  const ctx = () => engine.ctx as unknown as { currentTime: number };
  /** Runs the module clock for some seconds, which are beats, as the song is at 60 bpm. */
  const run = (seconds: number) => { for (let i = Math.round(seconds / Engine.TICK); i > 0; i--) { engine.tick(); ctx().currentTime += Engine.TICK; } };
  const sync = (s: Song) => { song = s; engine.syncSong(s); };
  const heard = () => (engine.get(engineId(id, 'vca')) as unknown as { params: Record<string, number> }).params.level;
  const turn = (v: number, pd = LEVEL) => engine.knobs.turn(engineId(id, 'vca'), 'level', pd, engine.automation.heard(engineId(id, 'vca'), 'level') ?? 0.3, v);
  const grab = (held: boolean) => engine.knobs.grab(engineId(id, 'vca'), 'level', held);
  const start = (countIn = 0) => { engine.recorder.start(); engine.transport.play(countIn); run(0.05); };
  const line = () => trackLines(song.tracks[0].instrument)[0]?.points;
  const give = (points: Line) => sync(updateInstrument(song, id, p => withLine(p, 'vca', 'level', points)));

  beforeEach(() => {
    engine = new Engine();
    const s = setTempo(songFromPatch(setKnob(voicePatch(), 'vca', 'level', 0.3)), 60);
    id = s.tracks[0].id; out = []; writes = true;
    sync(putClip(s, id, makeClip(0, 8)));
    engine.recorder.arm(id);
    engine.knobs.setOn(true);
    engine.knobs.onMovement(m => {
      out.push(m);
      if (writes) sync(recordLine(song, m.trackId, { module: 'vca', param: m.param }, m.pd, m.own, m.points));
    });
  });

  it('writes a knob held on screen from the first turn until it is let go, and holds it there meanwhile', () => {
    start();
    run(1);
    grab(true);
    expect(turn(0.5)).toBe(true);
    expect(heard()).toBe(0.5);
    run(2); // resting in the hand is part of the movement
    turn(0.9);
    run(1);
    expect(out).toHaveLength(0);
    grab(false);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ trackId: id, own: 0.3, take: 1 });
    expect(lineAt(line(), LEVEL, 0.5)).toBe(0.3);
    expect(lineAt(line(), LEVEL, 2)).toBeCloseTo(0.5);
    expect(lineAt(line(), LEVEL, 3.5)).toBeCloseTo(0.9);
    expect(line().length).toBeLessThan(7);
    run(1);
    expect(heard()).toBeCloseTo(0.9);
    expect(song.tracks[0].instrument.modules.find(m => m.id === 'vca')!.params.level).toBe(0.3);
  });
  it('leaves a handful of points of a steady turn, though it comes in steps', () => {
    start();
    run(1);
    grab(true);
    for (let i = 0; i <= 25; i++) { turn(0.3 + i * 0.02); run(0.075); }
    grab(false);
    expect(line().length).toBeLessThan(5);
    expect(lineAt(line(), LEVEL, 2)).toBeCloseTo(0.57, 1);
  });
  it('ends a movement half a second after the last message of a controller', () => {
    start();
    turn(0.5);
    run(0.4);
    turn(0.6);
    run(0.4);
    expect(out).toHaveLength(0);
    run(0.2);
    expect(out).toHaveLength(1);
  });
  it('goes back to the old line after the release', () => {
    give([[0, 0.1]]);
    start();
    run(1);
    turn(0.8);
    run(0.3);
    expect(heard()).toBe(0.8);
    run(0.5);
    expect(heard()).toBeCloseTo(0.1);
    expect(engine.automation.offLine).toBe(0);
  });
  it('starts over when the loop goes round, and lets the new round write over the last', () => {
    sync({ ...song, loop: { start: 0, end: 4 } });
    start();
    run(3);
    grab(true);
    turn(0.7);
    run(2);
    expect(out).toHaveLength(1);
    expect(out[0].points[out[0].points.length - 1]).toEqual([4, 0.7]);
    grab(false);
    expect(out).toHaveLength(2);
    expect(out[1].points[0]).toEqual([0, 0.7]);
    expect(lineAt(line(), LEVEL, 0.5)).toBeCloseTo(0.7);
    expect(lineAt(line(), LEVEL, 2)).toBeCloseTo(0.3);
  });
  it('ends with the recording, or with the song', () => {
    start();
    grab(true);
    turn(0.5);
    run(1);
    engine.recorder.stop();
    expect(out).toHaveLength(1);
    expect(turn(0.6)).toBe(false);
    engine.transport.stop();
    start();
    run(0.5); // what rang has faded first
    turn(0.6);
    run(0.2);
    engine.transport.stop();
    expect(out).toHaveLength(2);
    expect(out[1].take).toBe(2);
    run(3);
    expect(heard()).toBe(0.3);
  });
  it('leaves alone what is not to be recorded', () => {
    expect(turn(0.5)).toBe(false); // nothing plays
    start(2);
    run(1);
    expect(turn(0.5)).toBe(false); // the count-in
    run(1.5);
    expect(turn(0.5, fixed)).toBe(false);
    expect(engine.knobs.turn('other|vca', 'level', LEVEL, 0.3, 0.5)).toBe(false);
    engine.knobs.setOn(false);
    expect(turn(0.5)).toBe(false);
    engine.knobs.setOn(true);
    expect(turn(0.5)).toBe(true);
  });
  it('writes a song that swings on the straight grid', () => {
    sync({ ...song, swing: { unit: 0.5, share: 2 / 3 } });
    start();
    run(1 + 2 / 3);
    turn(0.5);
    run(1);
    expect(out[0].points[0][0]).toBeCloseTo(1.5, 1);
  });
  it('keeps a knob in the hand through an edit of the song', () => {
    give([[0, 0.1]]);
    start();
    grab(true);
    turn(0.8);
    run(0.2);
    sync(updateInstrument(song, id, p => setKnob(p, 'vcf', 'res', 0.5)));
    run(0.2);
    expect(heard()).toBe(0.8);
  });
});
