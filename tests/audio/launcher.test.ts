// Clips launched from the grid: they start and end on the bar whenever the press comes, over the loop and the end of the song, and stop leaves nothing.
import { beforeEach, describe, expect, it } from 'vitest';
import { voicePatch } from '../fixtures';
import type { AudioPiece } from '../../src/core/audioClips';
import type { NoteReceiver } from '../../src/audio/noteReceiver';
import { Transport } from '../../src/audio/transport';
import { addScene, changeScene, putSlot } from '../../src/core/launchGrid';
import { addTrack, engineId, loopSong, makeClip, putClip, setTempo, songEnginePatch, songFromPatch, type Clip, type Note, type Song } from '../../src/core/song';

const note = (pitch: number, start: number, length = 0.5): Note => ({ pitch, start, length, vel: 1 });
/** A clip of four beats with a note on each. */
const four = (pitch: number, length = 0.5) => makeClip(0, 4, [0, 1, 2, 3].map(b => note(pitch, b, length)));

describe('launching', () => {
  let now: number, log: string[], transport: Transport, held: Map<string, number>, s: Song, a: string, b: string;
  const run = (t: number) => { for (; now < t - 1e-9; now += 0.025) transport.advance(now); };
  const load = (x: Song) => { s = x; transport.setSong(x, songEnginePatch(x)); };
  /** What a track starts between two times, as "pitch@time". */
  const starts = (track: string, from = 0, to = Infinity) => log.filter(l => l[0] === track[0]).map(l => l.slice(2)).filter(l => +l.split('@')[1] >= from - 1e-6 && +l.split('@')[1] < to - 1e-6);

  beforeEach(() => {
    now = 0; log = []; held = new Map();
    const receiver = (id: string): NoteReceiver => {
      const track = id.startsWith(`${a}|`) ? 'a' : 'b', key = (n: number) => `${track}${n}`;
      return {
        noteOn: (n, _v, t) => { log.push(`${track} ${n}@${t.toFixed(3)}`); held.set(key(n), t); },
        noteOff: n => void held.delete(key(n)), allOff: () => held.clear(),
      };
    };
    transport = new Transport({
      now: () => now, receiver: id => (id.endsWith('|keys') ? receiver(id) : undefined),
      audio: { play: (id, p: AudioPiece, when, until) => void log.push(`${id === a ? 'a' : 'b'} ${p.sample}+${p.offset.toFixed(2)}@${when.toFixed(3)}`) && void until, stopAll: (t, id) => void log.push(`stop ${id === a ? 'a' : 'all'}@${t.toFixed(3)}`) },
    });
    // At 60 bpm a beat is a second, and the song starts 0.05 s after Play
    let x = addTrack(setTempo(songFromPatch(voicePatch()), 60), voicePatch());
    x = { ...x, tracks: x.tracks.map(t => ({ ...t, instrument: voicePatch() })) };
    [a, b] = x.tracks.map(t => t.id);
    x = putClip(putClip(x, a, { ...four(40), length: 16, loop: 4 }), b, { ...four(50), length: 16, loop: 4 });
    x = addScene(addScene(x, 'One', undefined, 'one'), 'Two', undefined, 'two');
    load(putSlot(putSlot(putSlot(x, a, 'one', four(60)), b, 'one', four(70)), a, 'two', makeClip(0, 4, [note(64, 0), note(62, 2)])));
    expect(engineId(a, 'keys')).toContain('|keys');
  });

  it('changes one track at the next bar, and leaves the others on the timeline', () => {
    transport.play();
    run(2);
    transport.launcher.clip(a, 'two');
    run(9);
    expect(starts('a', 2, 9)).toEqual(['40@2.050', '40@3.050', '64@4.050', '62@6.050', '64@8.050']);
    expect(starts('b', 3, 6)).toEqual(['50@3.050', '50@4.050', '50@5.050']);
  });

  it.each([['50 ms before', 4.0], ['as soon as', 4.05], ['50 ms after', 4.1]])('starts on the bar for a press %s it', (_, press) => {
    transport.play();
    run(press);
    transport.launcher.clip(a, 'two');
    run(8);
    // The old clip's note for the bar was handed out before the press. The new one follows on the bar, or at once if that has passed
    const [old, first, next] = starts('a', 4, 8), t = +first.split('@')[1];
    expect(old).toBe('40@4.050');
    expect(first.startsWith('64@')).toBe(true);
    expect(t).toBeGreaterThanOrEqual(4.05 - 1e-3);
    expect(t).toBeLessThan(4.13);
    expect(next).toBe('62@6.050');
    expect(starts('a', 4, 8)).toHaveLength(3);
    run(8.02);
    expect([...held.keys()].filter(k => k === 'a40')).toEqual([]);
  });

  it('strikes a note once that both clips have on the bar', () => {
    load(putSlot(s, a, 'two', makeClip(0, 4, [note(40, 0, 2)])));
    transport.play();
    run(4);
    transport.launcher.clip(a, 'two');
    run(7);
    expect(starts('a', 4, 7)).toEqual(['40@4.050']);
    expect(transport.launcher.phase(a)).toBeCloseTo(2.95, 1);
  });

  it('plays only what is pressed from a standstill, and goes back there on Stop', () => {
    transport.seek(5);
    transport.launcher.clip(a, 'two');
    expect(transport.playing).toBe(true);
    run(5);
    expect(starts('a')).toEqual(['64@0.050', '62@2.050', '64@4.050']);
    expect(starts('b')).toEqual([]);
    transport.stop();
    expect(transport.position()).toBe(4);
    expect(transport.launcher.active).toBe(false);
    expect(held.size).toBe(0);
    // And Play then plays the timeline
    log = [];
    now += 1;
    transport.play();
    run(now + 0.5);
    expect(starts('a').map(x => x.split('@')[0])).toEqual(['40']);
  });

  it('passes the end of a loop and of the song, and comes back to them with the timeline', () => {
    load(loopSong(s, 0, 4));
    transport.play();
    run(2);
    transport.launcher.scene('one');
    run(21);
    expect(starts('a', 4, 21)).toHaveLength(17);
    expect(starts('b', 4, 21).every(x => x.startsWith('70'))).toBe(true);
    expect(transport.playing).toBe(true);
    transport.launcher.back();
    run(24.5);
    expect(transport.playing).toBe(false); // the song has ended long since
  });

  it('counts for the start of the loop when the song has gone back there already', () => {
    load(loopSong(s, 0, 4));
    transport.play();
    run(4);
    transport.launcher.clip(a, 'two');
    run(7);
    expect(starts('a', 4.06, 7)).toEqual(['62@6.050']);
    expect(starts('a', 4, 4.06)).toContain('64@4.050');
  });

  it('stops the song at the bar once everything launched has stopped', () => {
    transport.launcher.scene('one');
    run(2);
    transport.launcher.scene('one');
    run(4.2);
    expect(transport.playing).toBe(false);
    expect(starts('a', 4)).toEqual([]);
    expect(held.size).toBe(0);
    expect(transport.launcher.performance()).toMatchObject({ from: 0, to: 4, scenes: [{ id: 'one', at: 0 }] });
  });

  it('goes on to the next scene by itself, and ends after the last', () => {
    load(changeScene(changeScene(s, 'one', { rounds: 1 }), 'two', { rounds: 2 }));
    transport.launcher.scene('one');
    run(20);
    expect(starts('a')).toEqual(['60@0.050', '60@1.050', '60@2.050', '60@3.050', '64@4.050', '62@6.050', '64@8.050', '62@10.050']);
    expect(starts('b')).toHaveLength(4);
    expect(transport.playing).toBe(false);
  });

  it('comes back to the timeline at a bar, in the middle of a recording there', () => {
    const take: Clip = { ...makeClip(0, 16), kind: 'audio', audio: { sample: 'smp-x', at: 0, secs: 16 } };
    load({ ...s, tracks: s.tracks.map(t => (t.id === a ? { ...t, clips: [take] } : t)) });
    transport.play();
    run(2);
    transport.launcher.clip(a, 'one');
    run(5);
    transport.launcher.back(a);
    run(9);
    expect(log.filter(l => l.includes('smp') || l.startsWith('stop a@'))).toEqual(['a smp-x+0.00@0.050', 'stop a@4.050', 'stop a@8.050', 'a smp-x+8.00@8.050']);
  });

  it('plays a clip changed while it plays, and is silent once it is gone', () => {
    transport.launcher.clip(a, 'one');
    run(1);
    load(putSlot(s, a, 'one', { ...s.tracks[0].slots!.one, notes: [note(61, 2)] }));
    run(3);
    load(changeScene({ ...s, tracks: s.tracks.map(({ slots: _x, ...t }) => t) }, 'one', {}));
    run(9);
    expect(starts('a')).toEqual(['60@0.050', '60@1.050', '61@2.050']);
  });
});
