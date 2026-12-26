// Recordings fitted to the song's tempo: how they are stretched, where their clips go, and the guess of how many beats they have.
import { describe, expect, it } from 'vitest';
import { audioClip, audioStarting, isAudioClip, sanitizeTake, songFitted, wholeTake, type AudioClip } from '../../src/core/audioClips';
import { fittedAt, shownOf, stretchedTo, withBpm } from '../../src/core/audioTime';
import { splitClips } from '../../src/core/clipCut';
import { guessBeats } from '../../src/core/loopTempo';
import { deleteTime } from '../../src/core/sections';
import { putClip, songFromPatch, type Clip, type Song } from '../../src/core/song';
import { withRound } from '../../src/core/takeRounds';
import { voicePatch } from '../fixtures';

const T = { bpm: 120 };
/** Four seconds of sound at beat 8: 8 beats at 120, or whatever it is fitted from. */
const loop = (from = 8, t: Parameters<typeof audioClip>[0] = T) => audioClip(t, from, { sample: 'smp-a', secs: 4 }) as AudioClip;
/** A song with these clips on its one track. */
const songOf = (clips: Clip[], t: Partial<Song> = T): Song => { const s = { ...songFromPatch(voicePatch()), ...t }; return clips.reduce((x, c) => putClip(x, x.tracks[0].id, c), s); };
const whole = (clips: Clip[], t: Parameters<typeof audioClip>[0]) => audioStarting(clips, 0, 1000, t, false);

describe('a recording fitted to the tempo', () => {
  it('lasts the same beats at any tempo, with its sound stretched to them', () => {
    const c = withBpm(loop(), 105, T); // 7 beats
    expect(c).toMatchObject({ start: 8, length: 7, audio: { at: 0, bpm: 105 } });
    const [p] = whole([c], T);
    expect(p).toMatchObject({ start: 8, end: 15, offset: 0 });
    expect(p.fitted).toMatchObject({ sample: 'smp-a', secs: 3.5, map: [[0, 0], [4, 3.5]] });
    expect(whole([c], { bpm: 60 })[0].fitted!.secs).toBe(7);
    expect(whole([c], { bpm: 105 })[0].fitted).toBeUndefined(); // as it was played
    expect(whole([loop()], T)[0].fitted).toBeUndefined();
  });

  it('follows tempo changes on the way, and starts in the middle at the right place of the stretched sound', () => {
    const t = { bpm: 120, tempos: [{ beat: 12, bpm: 60 }] }, c = withBpm(loop(8, t), 120, t);
    expect(c.length).toBe(8);
    expect(fittedAt(t, 8, (c as AudioClip).audio)!.map).toEqual([[0, 0], [2, 2], [4, 6]]);
    expect(audioStarting([c], 14, 15, t, true)[0]).toMatchObject({ start: 14, offset: 4 });
  });

  it('keeps the sound at the start of a trimmed clip and at its end, there and back', () => {
    const c: Clip = { ...loop(), length: 4, audio: { ...loop().audio, at: -2 } }; // seconds 1 to 3
    const f = withBpm(c, 60, T);
    expect(f).toMatchObject({ start: 8, length: 2, audio: { at: -1 } });
    expect(shownOf(f, T)).toEqual({ from: 8, secs: 2, bpm: 60 });
    expect(withBpm(f, undefined, T)).toEqual(c);
    const late = withBpm({ ...loop(), length: 10, audio: { ...loop().audio, at: 2 } }, 60, T);
    expect(late).toMatchObject({ length: 6, audio: { at: 2 } });
    expect(withBpm({ ...loop(), loop: 8, length: 24 }, 60, T)).toMatchObject({ loop: 4, length: 12 });
  });

  it('is split, moved and shown whole by its beats', () => {
    const t = { bpm: 120, tempos: [{ beat: 10, bpm: 90 }] }, f = withBpm(loop(8, t), 120, t), s = songOf([f], t);
    const { song } = splitClips(s, [f.id], 11), [a, b] = song.tracks[0].clips as AudioClip[];
    expect(b.audio.at).toBe(-3);
    const [p, q] = whole([a, b], t);
    expect([p.joinOut, q.joinIn]).toEqual([true, true]);
    expect(q.fitted!.key).toBe(p.fitted!.key); // one stretched sound for both
    const moved = deleteTime(song, 0, 4).tracks[0].clips as AudioClip[];
    expect(moved.map(c => [c.start, c.audio.at])).toEqual([[4, 0], [7, -3]]);
    expect(wholeTake(b, t)).toMatchObject({ start: 8, length: 8 });
  });

  it('keeps the start of a round when another is chosen', () => {
    const c: Clip = { ...loop(), length: 4, audio: { ...loop().audio, secs: 6, rounds: { first: 2, each: 2, count: 3, now: 0 } } };
    const f = withBpm(c, 120, T);
    expect(whole([withRound(f, 2)], { bpm: 60 })[0]).toMatchObject({ start: 8, offset: 8 });
    expect(shownOf(withRound(f, 2), { bpm: 60 })).toEqual({ from: 8, secs: 2, bpm: 120 });
  });

  it('tells each stretched sound a song needs once', () => {
    const f = { ...withBpm(loop(0), 60, T), loop: 4, length: 16 };
    expect(songFitted(songOf([f, { ...f, id: 'clip-x', start: 32 }, loop(60)]))).toHaveLength(1);
    expect(songFitted(songOf([f], { bpm: 120, tempos: [{ beat: 8, bpm: 100 }] })).map(x => x.secs)).toEqual([2, 2.4]);
  });

  it('is kept by what reads a song back, unless the tempo makes no sense', () => {
    const { audio } = withBpm(loop(), 97.5, T);
    expect(sanitizeTake(audio)).toEqual(audio);
    for (const bpm of [0, -5, 1e9, 'x', NaN]) expect(sanitizeTake({ ...audio, bpm })).not.toHaveProperty('bpm');
    expect(isAudioClip(withBpm(loop(), 97.5, T))).toBe(true);
  });
});

describe('a recording stretched by its edge', () => {
  const secs = (c: Clip) => shownOf(c, T)!.secs;

  it('ends where its end is dragged, with the same of the recording', () => {
    const c = loop(), longer = stretchedTo(c, 'end', 20, T, 0.25), shorter = stretchedTo(longer, 'end', 14, T, 0.25);
    expect([longer.start, longer.length, longer.audio!.bpm]).toEqual([8, 12, 180]);
    expect([shorter.start, shorter.length]).toEqual([8, 6]);
    for (const x of [longer, shorter]) expect(secs(x)).toBeCloseTo(4);
  });
  it('begins where its start is dragged, and ends where it did', () => {
    const c = stretchedTo(loop(), 'start', 4, T, 0.25);
    expect([c.start, c.length]).toEqual([4, 12]);
    expect(secs(c)).toBeCloseTo(4);
  });
  it('goes from half to eight times its speed and no further, nor before the song', () => {
    expect(stretchedTo(loop(), 'end', 99, T, 0.25).length).toBe(16);
    expect(stretchedTo(loop(), 'end', 8.1, T, 0.25).length).toBe(1);
    expect(stretchedTo(loop(), 'end', 8.1, { bpm: 30 }, 0.25).audio!.bpm).toBe(3.75); // the slowest song, too
    expect(stretchedTo(loop(4), 'start', -3, T, 0.25)).toMatchObject({ start: 0, length: 12 });
  });
  it('stretches a trimmed piece by what it shows, a repeating one by its round, and no silence', () => {
    const [, piece] = splitClips(songOf([loop()]), [loop().id], 12).song.tracks[0].clips, cut = piece ?? loop();
    const long = stretchedTo(cut, 'end', cut.start + cut.length * 1.5, T, 0.25);
    expect(long.length).toBeCloseTo(cut.length * 1.5);
    expect(secs(long)).toBeCloseTo(secs(cut));
    expect(stretchedTo({ ...loop(), loop: 8, length: 16 }, 'end', 32, T, 0.25)).toMatchObject({ loop: 12, length: 24 });
    const late = { ...loop(), length: 10, audio: { ...loop().audio, at: 2 } };
    expect(stretchedTo(late, 'end', 22, T, 0.25)).toMatchObject({ length: 14, audio: { at: 2, bpm: 180 } });
  });
  it('is what it was when put back, and leaves notes alone', () => {
    const c = loop();
    expect(stretchedTo(c, 'end', 16, T, 0.25)).toBe(c);
    const notes: Clip = { id: 'n', kind: 'notes', start: 0, length: 4, notes: [] };
    expect(stretchedTo(notes, 'end', 8, T, 0.25)).toBe(notes);
  });
});

describe('the guess of how many beats a loop has', () => {
  it('takes the whole bars that need the least stretching', () => {
    expect(guessBeats(4, 120, 4)).toEqual({ beats: 8, bpm: 120 });
    expect(guessBeats(4.36, 120, 4).beats).toBe(8); // played at 110
    expect(guessBeats(4, 90, 4).beats).toBe(8); // 120 is nearer than 60
    expect(guessBeats(4, 90, 3).beats).toBe(6);
  });
  it('believes the name', () => {
    expect(guessBeats(4, 120, 4, 'Funk_90bpm')).toEqual({ beats: 6, bpm: 90 });
    expect(guessBeats(4.1, 120, 4, '90 BPM drums')).toMatchObject({ bpm: 90 }); // a tail, or silence
    expect(guessBeats(4, 120, 4, 'take 5').beats).toBe(8);
  });
  it('counts beats in a sound shorter than a bar', () => {
    expect(guessBeats(0.5, 120, 4)).toEqual({ beats: 1, bpm: 120 });
    expect(guessBeats(0.1, 120, 4).beats).toBe(1);
  });
});
