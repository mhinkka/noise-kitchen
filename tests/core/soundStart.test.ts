// Hearing someone begin to play, beside a metronome that the microphone hears too, and where in the song that is.
import { describe, expect, it } from 'vitest';
import { clickHeard, joinSong, SoundStart } from '../../src/core/soundStart';

const AT = { bar: 4, bpm: 120 };
/** Listens from 0 for some seconds, to a level for each moment, with clicks every half second. Returns when a sound was found to begin. */
function listen(secs: number, level: (t: number) => number, clicks = true, song?: (t: number) => number) {
  const s = new SoundStart();
  for (let t = 0; t < secs; t += 0.01) {
    const began = s.add(t, level(t), { click: clicks ? clickHeard(t, { ...AT, beat: t * 2 }) : undefined, song: song?.(t) });
    if (began !== undefined) return began;
  }
  return undefined;
}
/** The metronome as a microphone hears it from the speakers. */
const leak = (t: number) => (t % 0.5 < 0.06 ? 0.08 : 0.002);

describe('hearing someone begin', () => {
  it('hears a sound over a quiet room, and says when it began', () => {
    expect(listen(3, t => (t >= 1.3 ? 0.1 : 0.002))).toBeCloseTo(1.3, 1);
  });
  it('is not started by the metronome, nor by a steady hum', () => {
    expect(listen(20, leak)).toBeUndefined();
    expect(listen(20, () => 0.05)).toBeUndefined();
  });
  it('takes a sound that begins with a click to have begun there', () => {
    expect(listen(6, t => (t >= 3 ? 0.1 : leak(t)))).toBeCloseTo(3, 2);
  });
  it('hears a short, loud sound on a click once it knows the clicks', () => {
    expect(listen(6, t => (t >= 4 && t < 4.05 ? 0.4 : leak(t)))).toBeCloseTo(4, 2);
  });
  it('waits for quiet first, so that what rings on from before starts nothing', () => {
    expect(listen(3, t => (t < 1.2 ? (t < 0.05 ? 0.002 : 0.1) : 0.002), false)).toBeUndefined();
  });
  /** A song from the speakers, louder and softer by turns. */
  const song = (t: number) => 0.2 + 0.15 * Math.sin(t * 3);
  it('is not started by the song from the speakers, but by someone clearly louder', () => {
    const heard = (t: number) => song(t) * (0.3 + 0.1 * Math.sin(t * 40));
    expect(listen(20, heard, false, song)).toBeUndefined();
    expect(listen(20, t => heard(t) + (t >= 8 ? 0.5 : 0), false, song)).toBeCloseTo(8, 1);
  });
  it('hears someone over a song played on headphones', () => {
    expect(listen(6, t => (t >= 3 ? 0.05 : 0.002), true, song)).toBeCloseTo(3, 1);
  });
  it('leaves out a single bump', () => {
    expect(listen(3, t => (t >= 1.3 && t < 1.315 ? 0.2 : 0.002))).toBeUndefined();
  });
});

describe('joining the song', () => {
  const song = { bpm: 120, beatsPerBar: 4 };
  it('goes on in the bar as the metronome counted it', () => {
    const j = joinSong(song, 8, 10, { ...AT, beat: 5 }); // the second beat of a bar, begun at 9.5
    expect(j.from).toBe(8);
    expect(j.beatAt(10)).toBeCloseTo(9);
    expect(j.beatAt(11)).toBeCloseTo(11);
  });
  it('takes a sound a little before the bar line for the bar after it', () => {
    const j = joinSong(song, 8, 10, { ...AT, beat: 3.9 });
    expect(j.from).toBeCloseTo(7.9);
    expect(j.beatAt(10.05)).toBeCloseTo(8);
    expect(joinSong(song, 0, 10, { ...AT, beat: 3.9 }).from).toBe(0);
  });
  it('starts at the next bar line when the playhead is within a bar', () => {
    expect(joinSong(song, 5, 10, { ...AT, beat: 4 }).from).toBe(8);
  });
});
