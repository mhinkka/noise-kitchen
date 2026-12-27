// What comes from the song without a cable, as the voltages that jacks show.
import { beforeAll, expect, it } from 'vitest';
import type { AudioHost } from '../../src/audio/AudioModule';
import { noteSignal, strengthOf } from '../../src/audio/fedSignal';
import { PlayedNotes } from '../../src/audio/playedNotes';
import { SongFollower, type SongClock } from '../../src/audio/songClock';
import { KeysAudio } from '../../src/modules/keys';
import { FakeContext, installFakeAudio } from './fakeAudio';

beforeAll(() => installFakeAudio());

it('tells notes as voltages, the newest first in line, and keeps pitch and velocity after them', () => {
  const p = new PlayedNotes(), at = (t: number) => ['gate', 'voct', 'vel'].map(j => noteSignal(p, j, t)?.volts);
  p.start('track', 72, 1, 0.5); p.start('track', 48, 2, 0.8); p.end('track', 48, 3); p.end('track', 72, 4);
  expect([0.5, 1.5, 2.5, 3.5, 4.5].map(at)).toEqual([[undefined, undefined, undefined], [10, 1, 5], [10, -1, 8], [10, 1, 5], [0, -1, 8]]);
  expect(noteSignal(p, 'voct', 2.5)?.all).toBe('C5 1.00 V, C3 −1.00 V');
  expect([2.5, 4.5].map(t => strengthOf(noteSignal(p, 'vel', t)!))).toEqual([8, 0]); // no light for what is only kept
  p.forget(10);
  expect(at(10)).toEqual([0, -1, 8]);
  expect([noteSignal(p, 'voct', 2.5, 36)?.volts, noteSignal(p, 'kick', 2.5)]).toEqual([1, null]);
});

it('tells the wheels and lanes of KEYS too, from when they are due', () => {
  const ctx = new FakeContext(), k = new KeysAudio({ ctx, resume() { /* nothing */ }, notePlayed() { /* nothing */ }, emitGate() { /* nothing */ } } as unknown as AudioHost, 'k', { oct: 0, glide: 0, poly: 0, v8: 0 });
  k.control('bend', 1, 1, 'track');
  k.control('mod', 0.3, 1, 'track');
  const now = (t: number) => { ctx.currentTime = t; return [k.fed('bend')?.volts, k.fed('mod')?.volts]; };
  expect([now(0.5), now(1.5)]).toEqual([[0, 0], [2.5, 3]]);
});

it('tells the song as a clock only while it runs the sequencer', () => {
  const song = { playing: true, follows: () => true, position: () => 0 }, f = new SongFollower(() => song as unknown as SongClock, 's');
  const at = (beat: number) => { song.position = () => beat; return f.clock(4)?.volts; };
  expect([0, 0.1, 0.2, 0.25].map(at)).toEqual([10, 10, 0, 10]);
  song.follows = () => false;
  expect(f.clock(4)).toBeNull();
  song.follows = () => true; song.playing = false;
  expect(f.clock(4)).toBeNull();
});
