// What is said to somebody who plays a track that is not heard.
import { expect, it } from 'vitest';
import { makeGroup } from '../../src/core/groupTrack';
import { addTrack, mixTrack, renameTrack, setMasterVol, songFromPatch, trackLevels, type Song } from '../../src/core/song';
import { whySilent } from '../../src/core/whySilent';
import { voicePatch } from '../fixtures';

const base = (() => {
  const two = addTrack(songFromPatch(voicePatch()), voicePatch()), [a, b] = two.tracks;
  return renameTrack(renameTrack(two, a.id, 'Bass'), b.id, 'Lead');
})();
const [bass, lead] = base.tracks.map(t => t.id);
const why = (s: Song, id = bass) => whySilent(s, id);

it('tells of mute, solo and volumes, and of nothing on a track that is heard', () => {
  expect(why(base)).toBeUndefined();
  expect(why(mixTrack(base, bass, { mute: true }))).toMatch(/“Bass” is muted/);
  expect(why(mixTrack(base, lead, { mute: true }))).toBeUndefined();
  const solo = mixTrack(base, lead, { solo: true });
  expect([why(solo), why(solo, lead)]).toEqual([expect.stringMatching(/another track is soloed/), undefined]);
  expect(why(mixTrack(base, bass, { vol: 0 }))).toMatch(/volume of “Bass” is at 0%/);
  expect(why(setMasterVol(base, 0))).toMatch(/master volume/);
  expect(why(base, 'none')).toBeUndefined();
});

it('tells of the group a track is in, and whenever the engine keeps a track silent', () => {
  const grouped = makeGroup(base, bass, ['#111111']), group = grouped.tracks.find(t => t.isGroup)!.id;
  expect(why(mixTrack(grouped, group, { mute: true }))).toMatch(/in the group .* muted/);
  expect(why(mixTrack(grouped, group, { vol: 0 }))).toMatch(/volume of the group/);
  for (const s of [base, mixTrack(base, bass, { mute: true }), mixTrack(base, lead, { solo: true }), mixTrack(grouped, group, { mute: true })])
    for (const l of trackLevels(s).filter(x => x.id !== group)) expect(!!why(s, l.id)).toBe(l.silent);
});
