// A recording that the first note starts, and what is shown of it while it goes on.
import { beforeEach, expect, it } from 'vitest';
import { NoteRecorder, type Recorded } from '../../src/audio/noteRecorder';
import { Transport } from '../../src/audio/transport';
import { LivePeaks } from '../../src/core/livePeaks';
import { joinSong } from '../../src/core/soundStart';
import { setTempo, songEnginePatch, songFromPatch, type Song } from '../../src/core/song';
import type { Engine } from '../../src/audio/Engine';
import { LiveClips } from '../../src/ui/tracks/liveClips';
import { voicePatch } from '../fixtures';

let now: number, song: Song, transport: Transport, recorder: NoteRecorder, out: Recorded[], track: string;
const run = (t: number) => { for (; now < t - 1e-9; now += 0.025) { transport.advance(now); recorder.advance(); } };
const key = (t: number, vel: number, pitch = 60) => { run(t); recorder.played(`${track}|keys`, pitch, vel, t); };

beforeEach(() => {
  now = 0; out = [];
  song = setTempo(songFromPatch(voicePatch()), 60);
  track = song.tracks[0].id;
  transport = new Transport({ now: () => now, receiver: () => undefined, recording: () => recorder.state().recording });
  recorder = new NoteRecorder({ now: () => now, delay: () => 0 }, transport);
  recorder.onNotes(r => out.push(r));
  transport.setSong(song, songEnginePatch(song));
  recorder.arm(track);
});

/** Starts as the app does, the metronome having begun at 0. */
const begin = (t: number) => {
  const join = transport.playing ? undefined : joinSong(song, transport.position(), t, { beat: t, bar: 4, bpm: 60 });
  recorder.start(undefined, join?.beatAt);
  if (join) transport.playAlong(join.beatAt);
};

it('has the note that started it, in time with the metronome, with the song standing still', () => {
  recorder.awaitNote(begin);
  key(5, 0.8);
  expect(recorder.state().recording).toBe(true);
  key(6, 0);
  run(7);
  recorder.stop();
  expect(out[0].notes[0].start).toBeCloseTo(1, 5);
  expect(out[0].notes[0].length).toBeCloseTo(1, 5);
});

it('starts where the song is when it plays', () => {
  transport.play();
  recorder.awaitNote(begin);
  key(3.05, 0.8);
  key(3.55, 0);
  run(4);
  recorder.stop();
  expect(out[0].notes[0].start).toBeCloseTo(3, 5);
});

it('waits for two seconds without a note after a recording was ended', () => {
  transport.play();
  recorder.awaitNote(begin);
  key(1, 0.8); key(1.2, 0);
  run(2);
  recorder.stop();
  key(2.5, 0.8); key(2.6, 0);
  expect(recorder.state().recording).toBe(false);
  key(4.7, 0.8);
  expect(recorder.state().recording).toBe(true);
});

it('shows a clip that grows, with the note held down, in red', () => {
  const live = new LiveClips({ recorder, transport, takes: { now: () => undefined } } as unknown as Engine, track, () => ({ clips: [] }));
  transport.play();
  recorder.start();
  run(1.05);
  const first = live.of(song, song.tracks[0])!;
  expect(first.track.clips).toHaveLength(1);
  expect(first.track.clips[0].length).toBeCloseTo(1, 1);
  expect(first.red.has(first.track.clips[0].id)).toBe(true);
  key(1.55, 0.8);
  run(6.05);
  const { track: { clips: [clip] } } = live.of(song, song.tracks[0])!;
  expect(clip.notes[0].length).toBeCloseTo(4.5, 1);
  expect(clip.length).toBeCloseTo(6, 1);
  expect(song.tracks[0].clips).toHaveLength(0);
});

it('gathers the loudness of a sound as it comes in', () => {
  const p = new LivePeaks(48000);
  for (let i = 0; i < 30; i++) p.add(new Float32Array(4096).fill(i < 15 ? 0.25 : -0.5));
  expect(p.bins).toBe(512);
  const v = p.from(0);
  expect([v[0], v[1]]).toEqual([0, 0.25]);
  expect(v[2 * 511]).toBe(-0.5);
});
