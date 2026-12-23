// Songs going out of this browser and coming in: share links, files, copies, and the part an audio file holds.
import { describe, expect, it } from 'vitest';
import { audioClip } from '../../src/core/audioClips';
import { isShareHash, isSongHash, readShareHash, readSongHash, songUrl } from '../../src/core/shareLink';
import { addTrack, loopSong, makeClip, masterVol, mixTrack, putClip, sanitizeSong, setMasterVol, type Song, songFromPatch, toggleLoop } from '../../src/core/song';
import { categorizeSong, cutSong, describeSong, freshSong, partOf, renameSong, songName, stemsOf } from '../../src/core/songShare';
import { notesStarting } from '../../src/core/songPlayback';
import { makeSub, sampleIds } from '../../src/core/subpatch';
import { makeModule } from '../../src/core/patch';
import { voicePatch } from '../fixtures';

const BASE = 'https://example.test/synth/';
const hashOf = (url: string) => url.slice(url.indexOf('#'));

/** Two tracks, one clip on each: beats 0–4 and, repeating, 4–10. */
function song(): Song {
  let s = addTrack(songFromPatch({ ...voicePatch(), name: 'Lead' }), { ...voicePatch(), name: 'Bass' });
  s = mixTrack(s, s.tracks[1].id, { vol: 0.5, pan: -0.25, mute: true });
  s = putClip(s, s.tracks[0].id, makeClip(0, 4, [{ pitch: 60, start: 0.25, length: 1, vel: 0.8 }, { pitch: 64, start: 3, length: 4, vel: 0.5 }]));
  s = putClip(s, s.tracks[1].id, { ...makeClip(4, 6, [{ pitch: 36, start: 0, length: 1, vel: 1 }]), loop: 2 });
  return setMasterVol(categorizeSong(describeSong(renameSong(loopSong(s, 4, 8), 'My song'), 'What it is.'), 'Ambient'), 1.5);
}

/** A song without the ids of its tracks and clips, which are made anew for every copy. */
const withoutIds = (s: Song) => ({ ...s, tracks: s.tracks.map(({ id: _id, ...t }) => ({ ...t, clips: t.clips.map(({ id: _clip, ...c }) => c) })) });

describe('a song in a share link', () => {
  it('opens as it was, but for its ids', async () => {
    const s = song(), hash = hashOf(await songUrl(s, BASE));
    expect(isSongHash(hash)).toBe(true);
    const back = await readSongHash(hash);
    expect(withoutIds(back!)).toEqual(withoutIds(s));
    expect(new Set(back!.tracks.map(t => t.id)).size).toBe(2);
  });

  it('is not taken for a shared instrument', async () => {
    const hash = hashOf(await songUrl(song(), BASE));
    expect(isShareHash(hash)).toBe(false);
    expect(await readShareHash(hash)).toBeNull();
  });

  it('keeps recorded notes closer in time than anyone hears', async () => {
    const start = 1.23456789, s = songFromPatch(voicePatch());
    const back = await readSongHash(hashOf(await songUrl(putClip(s, s.tracks[0].id, makeClip(0, 4, [{ pitch: 60, start, length: 1 / 3, vel: 0.8 }])), BASE)));
    expect(back!.tracks[0].clips[0].notes[0].start).toBeCloseTo(start, 4);
  });

  it('gives null when it is damaged', async () => {
    const hash = hashOf(await songUrl(song(), BASE));
    expect(await readSongHash(hash.slice(0, 60))).toBeNull();
    expect(await readSongHash('#sz!!!')).toBeNull();
    for (const x of [null, 5, {}, { tracks: 3 }]) expect(await readSongHash('#sj' + btoa(JSON.stringify(x)))).toBeNull();
    // Odd data inside is repaired as in a file
    const odd = await readSongHash('#sj' + btoa(JSON.stringify({ tracks: [null, { clips: [null, { kind: 'notes', start: 0, length: 4, notes: [[60, 0, 1], ['x'], null] }] }] })));
    expect(odd!.tracks[0].clips[0].notes).toEqual([{ pitch: 60, start: 0, length: 1, vel: 0.8 }]);
  });
});

describe('a song’s category and master volume', () => {
  it('are left out when they say nothing, and checked when read back', () => {
    const s = song();
    expect('category' in categorizeSong(s, '')).toBe(false);
    expect('vol' in setMasterVol(s, 1)).toBe(false);
    expect(setMasterVol(s, 9).vol).toBe(2);
    const odd = sanitizeSong({ ...s, vol: -3, category: 'classical' })!;
    expect([odd.vol, odd.category]).toEqual([0, 'Classical']);
    expect(masterVol(sanitizeSong({ ...s, vol: 'loud' })!)).toBe(1);
  });
});

describe('a song’s description', () => {
  it('can be changed and taken away', () => {
    const s = song();
    expect(describeSong(s, '**New**').desc).toBe('**New**');
    expect('desc' in describeSong(s, '  ')).toBe(false);
    expect(describeSong(s, 'x'.repeat(5000)).desc).toHaveLength(2000);
  });
});

describe('a song’s name', () => {
  it('is Untitled song until it has one', () => {
    const s = songFromPatch(voicePatch());
    expect(songName(s)).toBe('Untitled song');
    expect(songName(renameSong(s, 'Dawn'))).toBe('Dawn');
    expect('name' in renameSong(renameSong(s, 'Dawn'), '')).toBe(false);
  });
});

describe('freshSong', () => {
  it('shares no track or clip id with the original, and is otherwise the same', () => {
    const s = song(), copy = freshSong(s);
    const ids = (x: Song) => x.tracks.flatMap(t => [t.id, ...t.clips.map(c => c.id)]);
    expect(ids(copy).some(id => ids(s).includes(id))).toBe(false);
    expect(withoutIds(copy)).toEqual(withoutIds(s));
    expect(sanitizeSong(copy)).toEqual(copy);
  });
});

describe('the part of a song to export', () => {
  it('is the whole song to the end of its last bar, the loop, or bars from the start', () => {
    const s = song();
    expect(partOf(s, 'song', 2)).toEqual({ from: 0, to: 12 });
    expect(partOf(s, 'loop', 2)).toEqual({ from: 4, to: 8 });
    expect(partOf(s, 'bars', 2)).toEqual({ from: 0, to: 8 });
  });

  it('is missing without clips, with the loop off, or with no bars', () => {
    expect(partOf(songFromPatch(voicePatch()), 'song', 2)).toBeNull();
    expect(partOf(toggleLoop(song()), 'loop', 2)).toBeNull();
    expect(partOf(song(), 'bars', 0)).toBeNull();
  });

  it('is cut so that no note starts or goes on past its end', () => {
    const s = cutSong(song(), 7), notes = s.tracks.flatMap(t => notesStarting(t.clips, 0, 100));
    expect(s.loop).toBeUndefined();
    expect(notes.map(n => [n.pitch, n.start, n.end])).toEqual([[60, 0.25, 1.25], [64, 3, 4], [36, 4, 5], [36, 6, 7]]);
    expect(cutSong(song(), 4).tracks[1].clips).toEqual([]);
  });
});

describe('stemsOf', () => {
  it('gives each track that is heard as a song of its own, whatever is soloed there', () => {
    const s = song(), [a, b] = s.tracks, sound = { modules: [makeModule('audio', 'out')], cables: [] };
    const two = { ...s, tracks: [{ ...a, name: 'Lead!', instrument: sound }, { ...b, name: 'Bass', instrument: sound, solo: true, mute: undefined }] };
    expect(stemsOf(two).map(x => [x.name, x.song.tracks.length, x.song.tracks[0].solo])).toEqual([['02-bass', 1, undefined]]);
    const both = stemsOf({ ...two, tracks: two.tracks.map(t => ({ ...t, solo: undefined })) });
    expect(both.map(x => x.name)).toEqual(['01-lead', '02-bass']);
    expect(both[0].song.bpm).toBe(s.bpm);
    expect(stemsOf({ ...two, tracks: two.tracks.map(t => ({ ...t, instrument: { modules: [], cables: [] } })) })).toEqual([]);
  });
  it('has a track that only plays a recording, whose rack is empty', () => {
    const s = song(), take = audioClip(s, 0, { sample: 'smp-1', secs: 2 }), bare = { ...s.tracks[0], instrument: { modules: [], cables: [] } };
    expect(stemsOf({ ...s, tracks: [{ ...bare, clips: [take] }] }).map(x => x.song.tracks[0].id)).toEqual([bare.id]);
    expect(stemsOf({ ...s, tracks: [{ ...bare, clips: [take], mute: true }] })).toEqual([]);
  });
});

describe('sampleIds', () => {
  it('finds samples inside sub-patches, each once', () => {
    const a = makeModule('sampler', 'a'), b = makeModule('sampler', 'b');
    const p = { modules: [{ ...a, sample: 'smp-1' }, { ...b, sample: 'smp-1' }, { ...makeModule('sampler', 'c'), sample: 'smp-2' }], cables: [] };
    expect(sampleIds(p)).toEqual(['smp-1', 'smp-2']);
    expect(sampleIds(makeSub(p, ['a', 'c'], 'BOX', 'box')).sort()).toEqual(['smp-1', 'smp-2']);
  });
});
