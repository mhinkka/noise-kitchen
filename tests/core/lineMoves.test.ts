// Lines of knobs that go along with the clips they lie under.
import { describe, expect, it } from 'vitest';
import type { Line } from '../../src/core/automation';
import { bringing, broughtBy, linesCarried } from '../../src/core/lineMoves';
import { MIX } from '../../src/core/mixLines';
import { duplicateTrack, putClip, songFromPatch, updateInstrument, type Clip, type Song } from '../../src/core/song';
import { copyClips, placedClips } from '../../src/core/timeline';
import { copyOfClips, placeCopies, sanitizeCopied } from '../../src/core/trackCopy';
import { lineAtPlace, putLine } from '../../src/core/trackLines';
import { voicePatch } from '../fixtures';

const VOL = { module: MIX, param: 'vol' };
const clip = (id: string, start: number, length = 4): Clip => ({ id, kind: 'notes', start, length, notes: [] });
const songOf = (points: Line, ...clips: Clip[]): Song => { const s = songFromPatch(voicePatch()), id = s.tracks[0].id; return putLine(clips.reduce((x, c) => putClip(x, id, c), s), id, VOL, points); };
const vol = (s: Song, i = 0) => lineAtPlace(s, s.tracks[i].id, VOL);
const move = (s: Song, id: string, start: number) => { const { trackId, clip: c } = placedClips(s, [id])[0]; return linesCarried(s, putClip(s, trackId, { ...c, start })); };
const RISE: Line = [[0, 0.2], [4, 0.2], [8, 1], [8, 0.5]];

describe('a clip that moves', () => {
  it('takes its stretch along, and leaves the value from before it, with nothing changed around', () => {
    expect(vol(move(songOf(RISE, clip('a', 4), clip('b', 0)), 'a', 12))).toEqual([[0, 0.2], [8, 0.2], [8, 0.5], [12, 0.5], [12, 0.2], [16, 1], [16, 0.5]]);
  });

  it('takes a line drawn for it alone along as a whole', () => {
    expect(vol(move(songOf([[4, 0.2], [8, 1]], clip('a', 4)), 'a', 12))).toEqual([[12, 0.2], [16, 1]]);
    // but not over a clip that hears it
    expect(vol(move(songOf([[4, 0.2], [8, 1]], clip('a', 4), clip('b', 8)), 'a', 12))).toEqual([[8, 0.2], [8, 1], [12, 1], [12, 0.2], [16, 1]]);
  });

  it('leaves the line to a clip that lies there too, and does nothing where only the length changed', () => {
    const s = songOf(RISE, clip('a', 4), clip('b', 4));
    expect(vol(move(s, 'a', 12))!.slice(0, 4)).toEqual(RISE);
    expect(linesCarried(s, putClip(s, s.tracks[0].id, clip('a', 5, 3))).tracks[0].auto).toEqual(s.tracks[0].auto);
  });

  it('changes places with another, each with its own', () => {
    const s = songOf([[0, 0.1], [4, 0.1], [4, 0.9]], clip('a', 0), clip('b', 4), clip('c', 8)), id = s.tracks[0].id;
    const line = vol(linesCarried(s, putClip(putClip(s, id, clip('a', 4)), id, clip('b', 0))))!;
    expect(line).toEqual([[0, 0.9], [4, 0.9], [4, 0.1], [8, 0.1], [8, 0.9]]);
  });
});

describe('a copy', () => {
  it('brings the stretch along and leaves the first as it is', () => {
    const s = songOf(RISE, clip('a', 4)), made = copyClips(bringing(s, placedClips(s, ['a']))).map(p => ({ ...p, clip: { ...p.clip, start: 8 } }));
    const next = linesCarried(s, putClip(s, made[0].trackId, made[0].clip), broughtBy(made));
    expect(vol(next)).toEqual([[0, 0.2], [4, 0.2], [8, 1], [8, 0.2], [12, 1], [12, 0.5]]);
  });

  it('brings it through the clipboard, also to a track without a line, whose own value counts around it', () => {
    const s = songOf(RISE, clip('a', 4)), two = duplicateTrack(s, s.tracks[0].id), [, t] = two.tracks;
    const bare = putLine(two, t.id, VOL, []), copied = sanitizeCopied(JSON.parse(JSON.stringify(copyOfClips(bare, ['a']))));
    if (copied?.kind !== 'clips') throw new Error('nothing copied');
    const [p] = placeCopies(bare, copied.rows, t.id, 20, copied.lines), next = linesCarried(bare, putClip(bare, p.trackId, p.clip), broughtBy([p]));
    const own = bare.tracks[1].vol, line = vol(next, 1)!;
    expect(own).toBe(1); // where it ends too, so nothing is needed there
    expect(line).toEqual([[0, 1], [20, 1], [20, 0.2], [24, 1]]);
    expect(vol(next)).toEqual(RISE);
  });
});

it('moves the line of a knob only to an instrument built alike', () => {
  const s = songFromPatch(voicePatch()), cutoff = (x: Song, i: number) => ({ module: x.tracks[i].instrument.modules.find(m => m.type === 'vcf')!.id, param: 'cutoff' }), a = putClip(duplicateTrack(s, s.tracks[0].id), s.tracks[0].id, clip('a', 4));
  const from = putLine(a, s.tracks[0].id, cutoff(s, 0), [[4, 300], [8, 3000]]), [one, two] = from.tracks;
  const to = (x: Song) => linesCarried(x, putClip(x, two.id, clip('a', 4)));
  expect(lineAtPlace(to(from), two.id, cutoff(from, 1))).toEqual([[0, 800], [4, 800], [4, 300], [8, 3000], [8, 800]]);
  expect(lineAtPlace(to(from), one.id, cutoff(from, 0))).toBeUndefined(); // it was for that clip alone
  const other = updateInstrument(from, two.id, p => ({ ...p, modules: p.modules.slice(0, -1) }));
  expect(lineAtPlace(to(other), two.id, cutoff(other, 1))).toBeUndefined();
});
