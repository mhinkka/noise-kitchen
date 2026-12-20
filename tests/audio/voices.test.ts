// Handing notes to voices: mono and poly, at exact times, from the keyboard and a track at once.
import { describe, expect, it } from 'vitest';
import { VoiceAllocator } from '../../src/audio/voices';

/** An allocator with n voices, and a log of what it asked for: "0:60@1" a new note, "0~60@1" a pitch change, "0x@1" a gate closing. */
function allocator(n: number) {
  const log: string[] = [];
  const a = new VoiceAllocator({
    play: (v, note, vel, t) => log.push(`${v}${vel === null ? '~' : ':'}${note}@${t}`),
    stop: (v, t) => log.push(`${v}x@${t}`),
  }, n);
  return { a, log };
}

describe('VoiceAllocator', () => {
  it('in mono, goes back to the note still held without a new gate', () => {
    const { a, log } = allocator(1);
    a.noteOn(60, 1, 1, 'live'); a.noteOn(64, 1, 2, 'live'); a.noteOff(64, 3, 'live'); a.noteOff(60, 4, 'live');
    expect(log).toEqual(['0:60@1', '0:64@2', '0~60@3', '0x@4']);
  });

  it('in poly, gives each note the voice free the longest, then the oldest one', () => {
    const { a, log } = allocator(2);
    a.noteOn(60, 1, 1, 'live'); a.noteOn(64, 1, 2, 'live'); a.noteOff(60, 3, 'live'); a.noteOn(67, 1, 4, 'live'); a.noteOn(72, 1, 5, 'live');
    expect(log).toEqual(['0:60@1', '1:64@2', '0x@3', '0:67@4', '1:72@5']);
  });

  it('passes on the velocity', () => {
    const got: (number | null)[] = [];
    new VoiceAllocator({ play: (_v, _n, vel) => got.push(vel), stop: () => {} }).noteOn(60, 0.3, 0, 'track');
    expect(got).toEqual([0.3]);
  });

  it('keeps a note held by the track when the same key is let go, and the other way round', () => {
    for (const n of [1, 4]) for (const [first, second] of [['live', 'track'], ['track', 'live']] as const) {
      const { a, log } = allocator(n);
      a.noteOn(60, 1, 1, 'live'); a.noteOn(60, 1, 2, 'track'); a.noteOff(60, 3, first);
      expect(a.anyOn()).toBe(true);
      a.noteOff(60, 4, second);
      expect(log).toEqual(['0:60@1', '0:60@2', '0x@4']);
    }
  });

  it('lets go of only one source with allOff', () => {
    const { a, log } = allocator(4);
    a.noteOn(60, 1, 1, 'live'); a.noteOn(64, 1, 1, 'track');
    a.allOff(2, 'track');
    expect(log.slice(2)).toEqual(['1x@2']);
    a.allOff(3, 'live');
    expect(a.anyOn()).toBe(false);
  });

  it('sustains the keys played live, not the notes of the track', () => {
    const { a, log } = allocator(4);
    a.setSustain(true, 0);
    a.noteOn(60, 1, 1, 'live'); a.noteOn(64, 1, 1, 'track');
    a.noteOff(60, 2, 'live'); a.noteOff(64, 2, 'track');
    expect(log.slice(2)).toEqual(['1x@2']);
    a.setSustain(false, 5);
    expect(log.slice(3)).toEqual(['0x@5']);
  });

  it('keeps each voice in order when notes are given ahead of time', () => {
    const { a, log } = allocator(1);
    a.noteOn(60, 1, 10, 'track'); a.noteOff(60, 10.5, 'track'); // scheduled ahead
    a.noteOn(72, 1, 10.1, 'live'); // pressed before then: its gate must not be closed by the track's note
    expect(log).toEqual(['0:60@10', '0x@10.5', '0:72@10.5']);
  });

  it('releases every note when the number of voices changes', () => {
    const { a, log } = allocator(1);
    a.noteOn(60, 1, 1, 'live'); a.setCount(4, 2);
    expect(log).toEqual(['0:60@1', '0x@2']);
    expect([a.count, a.anyOn()]).toEqual([4, false]);
  });
});
