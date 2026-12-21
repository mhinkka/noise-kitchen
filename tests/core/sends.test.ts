// Shared effects: effect tracks, what tracks send to them, and how solo leaves them heard.
import { describe, expect, it } from 'vitest';
import { effectTracks, isEffectTrack, sendsOf, setSend } from '../../src/core/sends';
import { addTrack, mixTrack, removeTrack, sanitizeSong, songFromPatch, trackLevels, type Song } from '../../src/core/song';
import { makeSub } from '../../src/core/subpatch';
import { build } from '../../src/presetKit';
import { voicePatch } from '../fixtures';

const hall = () => build([['ret', 'return'], ['rev', 'plate'], ['out', 'audio']], 'ret.l>rev.l ret.r>rev.r rev.l>out.l rev.r>out.r');
/** Two instruments and a hall, which the first sends to. */
function mixed(): { s: Song; a: string; b: string; fx: string } {
  let s = addTrack(addTrack(songFromPatch(voicePatch()), voicePatch()), hall());
  const [a, b, fx] = s.tracks.map(t => t.id);
  s = setSend(s, a, fx, 0.4);
  return { s, a, b, fx };
}

describe('effect tracks', () => {
  it('are the tracks whose instrument has RETURN, inside a sub-patch too', () => {
    const { s, fx } = mixed();
    expect(effectTracks(s).map(t => t.id)).toEqual([fx]);
    const wrapped = songFromPatch(makeSub(hall(), ['ret', 'rev'], 'Room', 'room'));
    expect(isEffectTrack(wrapped.tracks[0])).toBe(true);
  });

  it('take sends only to effect tracks, and never send themselves', () => {
    const { s, a, b, fx } = mixed();
    expect(sendsOf(s, s.tracks[0])).toEqual([{ to: fx, gain: 0.4 }]);
    const odd = setSend(setSend(s, b, a, 0.5), fx, fx, 0.5);
    expect(sendsOf(odd, odd.tracks[1])).toEqual([]);
    expect(sendsOf(odd, odd.tracks[2])).toEqual([]);
  });

  it('sets a send within range, and takes it away at 0', () => {
    const { s, a, fx } = mixed();
    expect(setSend(s, a, fx, 3).tracks[0].sends).toEqual({ [fx]: 1 });
    expect(setSend(s, a, fx, 0).tracks[0]).not.toHaveProperty('sends');
  });

  it('gives levels with the sends, and keeps an effect track heard while another track is soloed or heard alone', () => {
    const { s, a, b, fx } = mixed();
    const solo = trackLevels(mixTrack(s, a, { solo: true }));
    expect(solo.map(l => l.silent)).toEqual([false, true, false]);
    expect(solo[0].sends).toEqual([{ to: fx, gain: 0.4 }]);
    expect(trackLevels(s, b).map(l => l.silent)).toEqual([true, false, false]);
    expect(trackLevels(mixTrack(s, fx, { mute: true })).map(l => l.silent)).toEqual([false, false, true]);
    // Soloing only the effect track leaves the others as they are, as it alone would be silence
    expect(trackLevels(mixTrack(s, fx, { solo: true })).map(l => l.silent)).toEqual([false, false, false]);
  });

  it('keeps sends through storage, under the ids the tracks keep, and drops those to tracks that are gone', () => {
    const { s, a, fx } = mixed();
    expect(fx).not.toBe('bad id!');
    const raw = JSON.parse(JSON.stringify(s));
    raw.tracks[0].sends = { 'bad id!': 0.4, nowhere: 0.5, [a]: 'x' };
    raw.tracks[2].id = 'bad id!';
    const back = sanitizeSong(raw)!;
    expect(back.tracks[0].sends).toEqual({ [back.tracks[2].id]: 0.4 });
    expect(removeTrack(s, fx).tracks[0]).not.toHaveProperty('sends');
  });
});

describe('sends in copies, links and stems', () => {
  it('follow the new ids of a fresh copy and of a share link', async () => {
    const { freshSong, compactSong, expandSong } = await import('../../src/core/songShare');
    const { s } = mixed();
    const fresh = freshSong(s);
    expect(fresh.tracks[0].sends).toEqual({ [fresh.tracks[2].id]: 0.4 });
    const back = expandSong(JSON.parse(JSON.stringify(compactSong(s))))!;
    expect(back.tracks[0].sends).toEqual({ [back.tracks[2].id]: 0.4 });
  });

  it('give every stem the effect tracks it sends to, and effect tracks none of their own', async () => {
    const { stemsOf } = await import('../../src/core/songShare');
    const { s, a, b, fx } = mixed();
    expect(stemsOf(s).map(x => x.song.tracks.map(t => t.id))).toEqual([[a, fx], [b]]);
  });
});
