// Copying tracks and clips, and pasting them.
import { describe, expect, it } from 'vitest';
import { addTrack, makeClip, mixTrack, pasteTrack, putClip, songFromPatch, trackName, type Song } from '../../src/core/song';
import { copyOfClips, copyTrack, placeCopies, sanitizeCopied } from '../../src/core/trackCopy';
import { voicePatch } from '../fixtures';

const three = (): Song => ['A', 'B', 'C'].reduce<Song | null>((s, name) => (s ? addTrack(s, { ...voicePatch(), name }) : songFromPatch({ ...voicePatch(), name })), null)!;
const stored = (x: unknown) => sanitizeCopied(JSON.parse(JSON.stringify(x)));

describe('a copied track', () => {
  it('is pasted after another, into any song, with ids of its own', () => {
    const s = three(), [a, b] = s.tracks, full = mixTrack(putClip(s, a.id, makeClip(2, 4)), a.id, { vol: 0.5 });
    const copied = stored(copyTrack(full, a.id));
    if (copied?.kind !== 'track') throw new Error('not a track');
    const t = pasteTrack(full, copied.track, b.id);
    expect(t.tracks.map(trackName)).toEqual(['A', 'B', 'A', 'C']);
    const p = t.tracks[2];
    expect([p.vol, p.clips[0].start, p.color]).toEqual([0.5, 2, a.color]);
    expect(p.id).not.toBe(a.id);
    expect(p.clips[0].id).not.toBe(full.tracks[0].clips[0].id);
    expect(p.instrument.modules.some(m => a.instrument.modules.some(x => x.id === m.id))).toBe(false);
    expect(pasteTrack(three(), copied.track, 'gone').tracks.map(trackName)).toEqual(['A', 'B', 'C', 'A']);
  });
});

describe('copied clips', () => {
  const s = three(), [a, , c] = s.tracks, one = makeClip(4, 2), two = makeClip(6, 2);
  const full = putClip(putClip(s, a.id, one), c.id, two), copied = stored(copyOfClips(full, [one.id, two.id]));
  const rows = copied?.kind === 'clips' ? copied.rows : [];
  const put = (x: Song, track: string, beat: number) => placeCopies(x, rows, track, beat).map(p => [x.tracks.findIndex(t => t.id === p.trackId), p.clip.start]);

  it('keep their places relative to each other', () => {
    expect(rows.map(r => r.length)).toEqual([1, 0, 1]);
    expect(put(full, a.id, 20)).toEqual([[0, 20], [2, 22]]);
    expect(placeCopies(full, rows, a.id, 0).some(p => p.clip.id === one.id || p.clip.id === two.id)).toBe(false);
  });
  it('stay on the tracks there are', () => {
    expect(put(full, c.id, 0)).toEqual([[0, 0], [2, 2]]);
    const single = songFromPatch(voicePatch());
    expect(put(single, single.tracks[0].id, 0)).toEqual([[0, 0], [0, 2]]);
  });
  it('are none without a selection, and none in broken data', () => {
    expect(copyOfClips(full, [])).toBeNull();
    for (const x of [null, 5, {}, { kind: 'track' }, { kind: 'clips', rows: [] }, { kind: 'clips', rows: [[{ start: 'x' }]] }, { kind: 'clips', rows: 'x' }]) expect(sanitizeCopied(x)).toBeNull();
  });
});
