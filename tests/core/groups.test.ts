// Track groups: which tracks are in one, how tracks move into and out of them, what is heard, and what goes along in copies, links and stems.
import { describe, expect, it } from 'vitest';
import { chordTrackOf } from '../../src/core/chordTrack';
import { gathered, isOn, joinGroup, membersOf, offBy, placeTrack, stepTrack, ungroup } from '../../src/core/groups';
import { canGroupOnto, groupOnto, makeGroup } from '../../src/core/groupTrack';
import { whyNotFreeze } from '../../src/core/freeze';
import { pieceOf } from '../../src/core/analysis/songParts';
import { isEffectTrack, sendsOf, setSend } from '../../src/core/sends';
import { addedTrack, addTrack, duplicateTrack, mixTrack, moveTrack, pasteTrack, removeTrack, sanitizeSong, songEnginePatch, songFromPatch, trackLevels, type Song } from '../../src/core/song';
import { compactSong, expandSong, freshSong, heardTracks, stemsOf } from '../../src/core/songShare';
import { copyTrack, sanitizeCopied } from '../../src/core/trackCopy';
import { build } from '../../src/presetKit';
import { voicePatch } from '../fixtures';

const hall = () => build([['ret', 'return'], ['rev', 'plate'], ['out', 'audio']], 'ret.l>rev.l ret.r>rev.r rev.l>out.l rev.r>out.r');

/** Tracks a, b, c, d, with b and c in the group g, which has their place. Ids are those letters. */
function band(): Song {
  let s = songFromPatch(voicePatch());
  for (let i = 0; i < 3; i++) s = addTrack(s, voicePatch());
  s = { ...s, tracks: s.tracks.map((t, i) => ({ ...t, id: 'abcd'[i] })) };
  s = makeGroup(s, 'b');
  const g = s.tracks[1].id;
  s = { ...s, tracks: s.tracks.map(t => ({ ...t, ...(t.id === g ? { id: 'g' } : t.group ? { group: 'g' } : {}) })) };
  return joinGroup(s, 'c', 'g');
}
/** The tracks as text, those in a group in brackets after it. */
const text = (s: Pick<Song, 'tracks'>) => s.tracks.map(t => (t.group ? `(${t.id})` : t.id)).join('');
const levels = (s: Song) => trackLevels(s).filter(l => !l.silent).map(l => l.id).join('');

describe('the tracks of a group', () => {
  it('stand after it, and go with it as it moves', () => {
    const s = band();
    expect(text(s)).toBe('ag(b)(c)d');
    expect(text(moveTrack(s, 'g', 0))).toBe('g(b)(c)ad');
    expect(text(placeTrack(s, 'g', { after: 'd' }))).toBe('adg(b)(c)');
    expect(placeTrack(s, 'g', { after: 'a', before: 'd' })).toBe(s);
  });

  it('are those put among them, and no longer those put elsewhere', () => {
    const s = band();
    expect(text(placeTrack(s, 'a', { after: 'g', before: 'b' }))).toBe('g(a)(b)(c)d');
    expect(text(placeTrack(s, 'd', { after: 'b', before: 'c' }))).toBe('ag(b)(d)(c)');
    // Right after the last: one from elsewhere stays out, one of its own stays in
    expect(text(placeTrack(s, 'a', { after: 'c', before: 'd' }))).toBe('g(b)(c)ad');
    expect(text(placeTrack(s, 'b', { after: 'c', before: 'd' }))).toBe('ag(c)(b)d');
    expect(text(placeTrack(s, 'b', { after: 'c', before: 'd', out: true }))).toBe('ag(c)bd');
    expect(text(placeTrack(s, 'c', { after: 'b', before: 'd', out: true }))).toBe('ag(b)cd');
    expect(text(placeTrack(s, 'c', { after: 'g', before: 'b', out: true }))).toBe('ag(c)(b)d'); // among its tracks there is no out
    expect(text(placeTrack(s, 'b', { before: 'a' }))).toBe('bag(c)d');
    const empty = joinGroup(joinGroup(s, 'b', undefined), 'c', undefined);
    expect(text(empty)).toBe('agcbd');
    expect(text(placeTrack(empty, 'd', { after: 'g', before: 'c' }))).toBe('ag(d)cb');
  });

  it('are reached and left a step at a time, unless the group is folded', () => {
    const walk = (id: string, by: 1 | -1, folded = false) => {
      const seen: string[] = [];
      for (let s = band(), next; seen.length < 9; s = next) { next = stepTrack(s, id, by, () => folded); if (next === s) break; seen.push(text(next)); }
      return seen;
    };
    expect(walk('d', -1)).toEqual(['ag(b)(c)(d)', 'ag(b)(d)(c)', 'ag(d)(b)(c)', 'adg(b)(c)', 'dag(b)(c)']);
    expect(walk('a', 1)).toEqual(['g(a)(b)(c)d', 'g(b)(a)(c)d', 'g(b)(c)(a)d', 'g(b)(c)ad', 'g(b)(c)da']);
    expect(walk('d', -1, true)).toEqual(['adg(b)(c)', 'dag(b)(c)']);
    expect(walk('g', 1)).toEqual(['adg(b)(c)']);
    expect(walk('g', -1)).toEqual(['g(b)(c)ad']);
    // A group steps over another whole
    const two = makeGroup(band(), 'd'), h = two.tracks[4].id;
    expect(text(stepTrack(two, h, -1)).replace(h, 'h')).toBe('ah(d)g(b)(c)');
  });

  it('are those dropped on it or on one of its tracks; a drop on any other track makes a group of the two', () => {
    const s = band(), on = (id: string, onto: string, x = s) => {
      const next = groupOnto(x, id, onto), made = addedTrack(x, next);
      return made ? text(next).replace(made.id, 'n') : text(next);
    };
    expect([on('a', 'g'), on('a', 'b'), on('d', 'c')]).toEqual(['g(b)(c)(a)d', 'g(b)(a)(c)d', 'ag(b)(c)(d)']);
    expect([on('a', 'd'), on('d', 'a'), on('b', 'a')]).toEqual(['g(b)(c)n(d)(a)', 'n(a)(d)g(b)(c)', 'n(a)(b)g(c)d']);
    // Not on itself, its own group or one it shares a group with, and no group into another
    for (const [id, onto] of [['a', 'a'], ['b', 'g'], ['b', 'c'], ['g', 'a'], ['a', 'x']]) {
      expect(canGroupOnto(s, id, onto)).toBe(false);
      expect(groupOnto(s, id, onto)).toBe(s);
    }
    const next = groupOnto(s, 'd', 'a');
    expect([gathered(next.tracks), next.tracks.filter(t => t.isGroup).length]).toEqual([next.tracks, 2]);
  });

  it('stay when it is dissolved, and go when it is deleted', () => {
    expect(text(ungroup(band(), 'g'))).toBe('abcd');
    expect(text(removeTrack(band(), 'g'))).toBe('ad');
    expect(text(removeTrack(band(), 'b'))).toBe('ag(c)d');
  });

  it('are put right when read back', () => {
    const s = band(), [a, g, b, c, d] = s.tracks;
    expect(gathered(s.tracks)).toBe(s.tracks);
    expect(text({ tracks: [...gathered([b, a, c, g, d])] })).toBe('ag(b)(c)d');
    expect(text({ tracks: [...gathered([a, b, { ...g, group: 'g' }, { ...c, group: 'nowhere' }])] })).toBe('ag(b)c');
    expect(sanitizeSong(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(text(sanitizeSong({ ...s, tracks: [{ ...a, group: 'd' }, d] })!)).toBe('ad');
  });
});

describe('copies of groups', () => {
  it('have copies of the tracks, which send to the same effect tracks', () => {
    const s = setSend(addTrack(band(), hall()), 'b', 'x', 0.3), fx = s.tracks[5].id, sent = setSend(s, 'b', fx, 0.5);
    const twice = duplicateTrack(sent, 'g'), copy = addedTrack(sent, twice)!;
    expect(twice.tracks.map(t => t.id).indexOf(copy.id)).toBe(4);
    const inside = membersOf(twice, copy.id);
    expect(inside).toHaveLength(2);
    expect(inside[0].sends).toEqual({ [fx]: 0.5 });
    expect(new Set(twice.tracks.map(t => t.id)).size).toBe(9);
    // A track of the group has its copy in it, too
    expect(membersOf(duplicateTrack(sent, 'b'), 'g')).toHaveLength(3);
  });

  it('come out of the clipboard whole, and go after a whole group', () => {
    const s = band(), copied = sanitizeCopied(JSON.parse(JSON.stringify(copyTrack(s, 'g'))));
    if (copied?.kind !== 'track') throw new Error('no track');
    expect(copied.members).toHaveLength(2);
    const pasted = pasteTrack(s, copied.track, 'b', copied.members), made = addedTrack(s, pasted)!;
    expect(pasted.tracks.indexOf(made)).toBe(4);
    expect(membersOf(pasted, made.id)).toHaveLength(2);
    // A single track put into another song is in no group there
    const one = copyTrack(s, 'b')!;
    expect(one.kind === 'track' && pasteTrack(songFromPatch(voicePatch()), one.track, '').tracks[1].group).toBe(undefined);
  });

  it('keep together under new ids and in share links', () => {
    for (const s of [freshSong(band()), expandSong(JSON.parse(JSON.stringify(compactSong(band()))))!]) {
      expect(s.tracks[1].isGroup).toBe(true);
      expect(s.tracks.map(t => t.group === s.tracks[1].id)).toEqual([false, false, true, true, false]);
    }
  });
});

describe('what is heard of a group', () => {
  it('goes through its instrument, or straight to its volume when nothing there takes it', () => {
    const s = band(), out = (x: Song) => trackLevels(x).find(l => l.id === 'b')!.out;
    expect(out(s)).toEqual({ to: 'g', direct: false });
    expect(out({ ...s, tracks: s.tracks.map(t => (t.id === 'g' ? { ...t, instrument: { modules: [], cables: [] } } : t)) })).toEqual({ to: 'g', direct: true });
    expect(trackLevels(s)[0]).not.toHaveProperty('out');
  });

  it('is silent with it, soloed with it, and heard through it', () => {
    const s = band();
    expect(levels(s)).toBe('agbcd');
    expect(levels(mixTrack(s, 'g', { mute: true }))).toBe('ad');
    expect(levels(mixTrack(s, 'g', { solo: true }))).toBe('gbc');
    expect(levels(mixTrack(s, 'b', { solo: true }))).toBe('gb');
    expect(levels(mixTrack(mixTrack(s, 'b', { solo: true }), 'g', { mute: true }))).toBe('');
    const off = mixTrack(s, 'g', { off: true });
    expect(levels(off)).toBe('agd'); // the group itself is off, not silenced
    expect(new Set(songEnginePatch(off).modules.map(m => m.id.split('|')[0]))).toEqual(new Set(['a', 'd']));
  });

  it('sends only to effect tracks outside of all groups, so that sound cannot go round', () => {
    const s = addTrack(band(), hall()), fx = s.tracks[5].id, sent = setSend(setSend(s, 'g', fx, 0.5), 'b', fx, 0.5);
    expect(isEffectTrack(sent.tracks[1])).toBe(false);
    expect(sendsOf(sent, sent.tracks[1])).toEqual([{ to: fx, gain: 0.5 }]);
    const inside = joinGroup(sent, fx, 'g');
    expect(sendsOf(inside, inside.tracks[1])).toEqual([]);
    expect(sendsOf(inside, inside.tracks[2])).toEqual([{ to: fx, gain: 0.5 }]);
  });

  it('switches its tracks off with it, which says so, and none of them is chosen to play chords', () => {
    const s = band(), quiet = mixTrack(s, 'g', { off: true }), [a, g, b] = quiet.tracks;
    expect([a, b].map(t => isOn(quiet, t))).toEqual([true, false]);
    expect([offBy(quiet, b), offBy(quiet, a), offBy(s, s.tracks[2])]).toEqual([g, undefined, undefined]);
    expect([chordTrackOf(s, 'b')?.id, chordTrackOf(quiet, 'b')?.id]).toEqual(['b', 'a']);
  });

  it('is in the stems and the analysis, with what it goes through', () => {
    const s = addTrack(band(), hall()), fx = s.tracks[5].id, sent = setSend(s, 'g', fx, 0.5);
    expect(stemsOf(sent).map(x => x.song.tracks.map(t => t.id).join(' '))).toEqual(['a', `b g ${fx}`, `c g ${fx}`, 'd']);
    expect(pieceOf(sent, { track: 'g' })!.tracks.map(t => t.id)).toEqual(['b', 'g', fx, 'c']);
    expect(pieceOf(sent, { without: 'g' })!.tracks.map(t => t.id)).toEqual(['a', 'd', fx]);
    expect(heardTracks(mixTrack(s, 'g', { vol: 0 })).map(t => t.id)).toEqual(['a', 'd', fx]);
    expect(whyNotFreeze(s.tracks[1])).toMatch(/group/);
  });
});
