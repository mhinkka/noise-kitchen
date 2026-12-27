// The assistant's operations that split clips and fade recordings, and what it reads of the fades.
import { describe, expect, it } from 'vitest';
import { musicFacts, partFacts } from '../../../src/core/ai/heardOps';
import { editSong, type EditWorld } from '../../../src/core/ai/operations';
import { describeClip } from '../../../src/core/ai/songReader';
import { makeClip, putClip, songFromPatch, type Clip, type Song } from '../../../src/core/song';
import { voicePatch } from '../../fixtures';

const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: [], cablePalette: [] };
const empty = songFromPatch(voicePatch()), id = empty.tracks[0].id;
const rec: Clip = { ...makeClip(4, 8), id: 'clip-rec', kind: 'audio', audio: { sample: 'smp-a', at: 0, secs: 10 } };
const song = putClip(putClip(empty, id, rec), id, { ...makeClip(16, 4), id: 'clip-notes' });

describe('the assistant’s clip operations', () => {
  it('split a clip and tell the id of the new part', () => {
    const r = editSong(song, [{ op: 'splitClip', clip: 'clip-rec', bar: 3 }], world), clips = r.song.tracks[0].clips;
    expect(clips.map(c => [c.start, c.length]).sort((a, b) => a[0] - b[0])).toEqual([[4, 4], [8, 4], [16, 4]]);
    expect(Object.values(r.made)).toEqual([clips.find(c => c.start === 8)!.id]);
    expect(r.changes[0]).toMatchObject({ clip: 'clip-rec', track: id });
    expect(() => editSong(song, [{ op: 'splitClip', clip: 'clip-rec', bar: 5 }], world)).toThrow(/from bar 2 to 4/);
  });

  it('takes the lines under a clip along as it is moved or copied, unless told not to', () => {
    const drawn = editSong(song, [{ op: 'setLine', track: id, knob: 'volume', points: [{ bar: 5, value: 20 }, { bar: 6, value: 100 }] }], world).song;
    const after = (op: object) => editSong(drawn, [{ clip: 'clip-notes', ...op }], world).song.tracks[0].auto!.vol!;
    expect(after({ op: 'moveClip', bar: 9 })).toEqual([[32, 0.2], [36, 1]]);
    expect(after({ op: 'copyClip', bars: [9] })).toEqual([[16, 0.2], [20, 1], [32, 1], [32, 0.2], [36, 1]]);
    expect(after({ op: 'moveClip', bar: 9, lines: false })).toEqual([[16, 0.2], [20, 1]]);
  });

  it('pick takes for some bars, stack recordings, and let go of the takes that do not play', () => {
    const two = putClip(song, id, { ...rec, id: 'clip-new', audio: { sample: 'smp-b', at: 0, secs: 8 } });
    const stacked = editSong(two, [{ op: 'stackTakes', clip: 'clip-new' }], world), read = (c: Clip) => describeClip(c, stacked.song, 1);
    const [one] = stacked.song.tracks[0].clips.filter(c => c.kind === 'audio');
    expect(stacked.changes[0].text).toMatch(/^Stacked recordings on “.*” as takes$/);
    expect(read(one)).toMatchObject({ takes: 'plays take 2 of 2', takeList: ['take 1: smp-a', 'take 2: smp-b'] });
    const name = stacked.song.tracks[0].id, picked = editSong(stacked.song, [{ op: 'pickTake', track: name, take: 1, fromBar: 2, toBar: 3 }], world);
    expect(picked.song.tracks[0].clips.filter(c => c.audio).map(c => [c.start, c.length, c.audio!.sample])).toEqual([[4, 4, 'smp-a'], [8, 4, 'smp-b']]);
    expect(picked.changes[0].text).toMatch(/^Picked take 1 on “.*” from bar 2 to 3$/);
    const all = editSong(picked.song, [{ op: 'pickTake', track: name, take: 1 }], world).song, kept = editSong(all, [{ op: 'keepTake', clip: 'clip-new' }], world).song;
    expect(kept.tracks[0].clips.filter(c => c.audio).map(c => [c.length, c.audio!.sample, 'spares' in c.audio!])).toEqual([[8, 'smp-a', false]]);
    const fails = (s: typeof song, op: object, why: RegExp) => expect(() => editSong(s, [op], world)).toThrow(why);
    fails(all, { op: 'pickTake', track: name, take: 1 }, /plays there already/);
    fails(all, { op: 'pickTake', track: name, take: 3 }, /at most 2 takes/);
    fails(all, { op: 'pickTake', track: name, take: 1, fromBar: 3, toBar: 3 }, /must be after/);
    fails(song, { op: 'pickTake', track: name, take: 1 }, /no takes to choose from/);
    fails(song, { op: 'stackTakes', clip: 'clip-rec' }, /lies over no other/);
    fails(song, { op: 'keepTake', clip: 'clip-rec' }, /keeps no other/);
    fails(song, { op: 'stackTakes', clip: 'clip-notes' }, /holds notes/);
  });

  it('close the gaps between clips of a track', () => {
    const cut = editSong(song, [{ op: 'splitClip', clip: 'clip-rec', bar: 2.5 }], world), rest = Object.values(cut.made)[0];
    const apart = editSong(cut.song, [{ op: 'moveClip', clip: rest, bar: 4 }], world).song, starts = (s: Song) => s.tracks[0].clips.map(c => `${c.id === rest ? 'rest' : c.id} ${c.start}`).sort();
    expect(starts(editSong(apart, [{ op: 'closeGaps', clip: 'clip-rec', to: rest }], world).song)).toEqual(['clip-notes 16', 'clip-rec 4', 'rest 6']);
    expect(() => editSong(apart, [{ op: 'closeGaps', clip: 'clip-rec', to: 'gone' }], world)).toThrow(/another clip/);
  });

  it('put a piece of a recording elsewhere in its row, and nowhere else', () => {
    const cut = editSong(song, [{ op: 'splitClip', clip: 'clip-rec', bar: 2.5 }], world), rest = Object.values(cut.made)[0];
    const s = editSong(cut.song, [{ op: 'movePiece', clip: 'clip-rec', before: 'end' }], world).song, at = (x: string) => s.tracks[0].clips.find(c => c.id === x)!;
    expect([at(rest).start, at('clip-rec').start, at('clip-notes').start]).toEqual([4, 10, 16]);
    expect(editSong(s, [{ op: 'movePiece', clip: 'clip-rec', before: rest }], world).song.tracks[0].clips.find(c => c.id === rest)!.start).toBe(6);
    expect(() => editSong(cut.song, [{ op: 'movePiece', clip: rest, before: 'clip-notes' }], world)).toThrow(/same row/);
    expect(() => editSong(song, [{ op: 'movePiece', clip: 'clip-rec', before: 'end' }], world)).not.toThrow();
    // Clips of notes change places as well
    const row = { ...song, tracks: song.tracks.map((t, i) => (i ? t : { ...t, clips: [{ ...makeClip(0, 4), id: 'n1' }, { ...makeClip(4, 2), id: 'n2' }] })) };
    expect(editSong(row, [{ op: 'movePiece', clip: 'n2', before: 'n1' }], world).song.tracks[0].clips.map(c => `${c.id} ${c.start}`).sort()).toEqual(['n1 2', 'n2 0']);
  });

  it('fade a recording, which is then read with its fades, and no clip of notes', () => {
    const r = editSong(song, [{ op: 'setFades', clip: 'clip-rec', in: 0.5, out: 2 }, { op: 'setFades', clip: 'clip-rec', in: 0 }], world);
    const clip = r.song.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(clip.audio).toEqual({ sample: 'smp-a', at: 0, secs: 10, fadeOut: 2 });
    expect(describeClip(clip, r.song)).toMatchObject({ fadesOut: '2 seconds' });
    expect(() => editSong(song, [{ op: 'setFades', clip: 'clip-notes', in: 1 }], world)).toThrow(/holds notes/);
    expect(() => editSong(song, [{ op: 'setFades', clip: 'clip-rec' }], world)).toThrow(/needs/);
  });

  it('transpose a recording and turn it round, which is then read, and no clip of notes', () => {
    const s = editSong(song, [{ op: 'transposeRecording', clip: 'clip-rec', semitones: -3 }, { op: 'reverseRecording', clip: 'clip-rec' }], world).song, clip = s.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(clip.audio).toMatchObject({ semis: -3, back: true });
    expect(describeClip(clip, s)).toMatchObject({ transposed: '-3 semitones', playsBackwards: true });
    const was = editSong(s, [{ op: 'transposeRecording', clip: 'clip-rec', semitones: 0 }, { op: 'reverseRecording', clip: 'clip-rec', on: false }], world).song;
    expect(was.tracks[0].clips.find(c => c.id === 'clip-rec')).toEqual(song.tracks[0].clips.find(c => c.id === 'clip-rec'));
    expect(() => editSong(song, [{ op: 'transposeRecording', clip: 'clip-rec', semitones: 13 }], world)).toThrow();
    expect(() => editSong(song, [{ op: 'reverseRecording', clip: 'clip-notes' }], world)).toThrow(/holds notes/);
  });

  it('take the silence out of a recording once its sound is known', () => {
    // Loud for the first two of its ten seconds and for the last
    const course = Uint8Array.from({ length: 2000 }, (_, i) => (i < 400 || i >= 1800 ? 12 : 150)), heard = { ...world, levels: (id: string) => (id === 'smp-a' ? course : undefined) };
    expect(() => editSong(song, [{ op: 'removeSilence', clip: 'clip-rec' }], world)).toThrow(/analyze_sound/);
    expect(() => editSong(song, [{ op: 'removeSilence', clip: 'clip-notes' }], heard)).toThrow(/holds notes/);
    expect(() => editSong(song, [{ op: 'removeSilence', clip: 'clip-rec', under: 75 }], heard)).toThrow(/smaller/);
    const cut = editSong(song, [{ op: 'removeSilence', clip: 'clip-rec' }], heard), was = song.tracks[0].clips.find(c => c.id === 'clip-rec')!, left = cut.song.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(left.start).toBe(was.start);
    expect(left.length).toBeLessThan(was.length);
    expect(cut.changes[0].text).toMatch(/^Took (a silence|\d silences) /);
  });

  it('split a recording at the hits that were found in it, and put the pieces on the beat', () => {
    const hits = [{ at: 0, strength: 1 }, { at: 0.95, strength: 0.9 }, { at: 1.55, strength: 0.2 }, { at: 2.1, strength: 0.8 }], heard = { ...world, hits: (id: string) => (id === 'smp-a' ? hits : undefined) };
    expect(() => editSong(song, [{ op: 'splitAtHits', clip: 'clip-rec' }], world)).toThrow(/analyze_sound/);
    expect(() => editSong(song, [{ op: 'splitAtHits', clip: 'clip-notes' }], heard)).toThrow(/holds notes/);
    const cut = editSong(song, [{ op: 'splitAtHits', clip: 'clip-rec', most: 2 }], heard), parts = Object.values(cut.made), was = song.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(parts).toHaveLength(2);
    expect(Object.keys(editSong(song, [{ op: 'splitAtHits', clip: 'clip-rec' }], heard).made)).toHaveLength(3);
    const on = editSong(cut.song, [{ op: 'putOnBeat', clip: 'clip-rec', to: parts[1], grid: 1 }], heard).song.tracks[0].clips;
    expect(parts.map(id => on.find(c => c.id === id)!.start % 1)).toEqual([0, 0]);
    expect(on.find(c => c.id === 'clip-rec')!.start).toBe(Math.round(was.start));
    expect(() => editSong(cut.song, [{ op: 'putOnBeat', clip: parts[1], to: 'clip-rec', grid: 1 }], heard)).toThrow(/later clip/);
  });

  it('stretch a recording between its hits without cutting it, and give it its own speed back', () => {
    const hits = [{ at: 0, strength: 1 }, { at: 0.95, strength: 0.9 }, { at: 2.1, strength: 0.8 }], heard = { ...world, hits: (id: string) => (id === 'smp-a' ? hits : undefined) };
    const ask = { op: 'stretchToBeat', clip: 'clip-rec', grid: 1 };
    expect(() => editSong(song, [ask], world)).toThrow(/analyze_sound/);
    const s = editSong(song, [ask], heard).song, clip = s.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(s.tracks[0].clips).toHaveLength(song.tracks[0].clips.length);
    expect(clip.audio!.paces!.length).toBeGreaterThan(1);
    expect(describeClip(clip, s)).toMatchObject({ hitsStretchedToTheGrid: true });
    expect(() => editSong(s, [ask], heard)).toThrow(/Nothing to stretch/);
    expect(editSong(s, [{ op: 'fitTempo', clip: 'clip-rec', own: true }], heard).song.tracks[0].clips.find(c => c.id === 'clip-rec')!.audio!.paces).toBeUndefined();
  });

  it('set the volume of a recording, which is then read, and of no clip of notes', () => {
    const s = editSong(song, [{ op: 'clipVolume', clip: 'clip-rec', volume: -6 }], world).song, clip = s.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(describeClip(clip, s)).toMatchObject({ volume: '-6 dB' });
    expect(describeClip(rec, s)).not.toHaveProperty('volume');
    expect(() => editSong(song, [{ op: 'clipVolume', clip: 'clip-notes', volume: -6 }], world)).toThrow(/holds notes/);
    expect(() => editSong(song, [{ op: 'clipVolume', clip: 'clip-rec', volume: 20 }], world)).toThrow(/volume/);
  });

  it('paint the volume along a recording, which is then read, and clear it', () => {
    const op = 'setClipVolumeLine', line = (points: object[], s = song, clip = 'clip-rec') => editSong(s, [{ op, clip, points }], world).song;
    const s = line([{ bar: 2.5, volume: -6 }, { bar: 3, volume: -6 }, { bar: 3, volume: -60 }, { bar: 3.5, volume: -60 }]), clip = s.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(describeClip(clip, s, 1).volumeLine).toBe('0 dB at bar 2, 0 dB at bar 2.5, -6 dB at bar 2.5, -6 dB at bar 3, silence at bar 3, silence at bar 3.5, 0 dB at bar 3.5, 0 dB at bar 4');
    expect(describeClip(clip, s).volumeLine).toMatch(/ask for this clip/);
    expect(line([], s).tracks[0].clips.find(c => c.id === 'clip-rec')!.audio).toEqual(rec.audio);
    expect(() => line([])).toThrow(/No volume is painted/);
    expect(() => line([{ bar: 2, volume: 0 }])).toThrow(/2 to/);
    expect(() => line([{ bar: 2, volume: 0 }, { bar: 5, volume: 0 }])).toThrow(/from bar 2 to 4/);
    expect(() => line([{ bar: 3, volume: 0 }, { bar: 2, volume: 0 }])).toThrow(/in order/);
    expect(() => line([{ bar: 5, volume: 0 }, { bar: 6, volume: 0 }], song, 'clip-notes')).toThrow(/holds notes/);
  });

  it('bend the pitch along a recording, beside its volume', () => {
    const line = (points: object[], s = song, clip = 'clip-rec') => editSong(s, [{ op: 'setClipPitchLine', clip, points }], world).song;
    const s = line([{ bar: 2.5, semitones: 0 }, { bar: 3, semitones: 2 }, { bar: 3, semitones: 0 }]), clip = s.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    expect(describeClip(clip, s, 1).pitchLine).toBe('0 semitones at bar 2, 0 semitones at bar 2.5, 2 semitones at bar 3, 0 semitones at bar 3, 0 semitones at bar 4');
    expect(clip.audio!.levels).toBeUndefined();
    expect(line([], s).tracks[0].clips.find(c => c.id === 'clip-rec')!.audio).toEqual(rec.audio);
    expect(() => line([{ bar: 2, semitones: 0 }, { bar: 3, semitones: 13 }])).toThrow(/12/);
    expect(() => line([{ bar: 5, semitones: 0 }, { bar: 6, semitones: 0 }], song, 'clip-notes')).toThrow(/changeNotes/);
  });

  it('put a recording in tune once its melody is known, by the key if the song has one', () => {
    const note = (at: number, sung: number) => ({ at, secs: 0.9, pitch: Math.round(sung), sung, vel: 1, sure: true });
    const heard = { ...world, melody: () => ({ notes: [note(0, 60.3), note(1, 63.2)], tuning: null, slides: 0, heard: 10 }) };
    const tune = (more: object, s = song, w = heard, clip = 'clip-rec') => editSong(s, [{ op: 'tuneRecording', clip, ...more }], w).song;
    const values = (s: typeof song) => s.tracks[0].clips.find(c => c.id === 'clip-rec')!.audio!.bends!.map(p => +p[1].toFixed(2));
    expect(values(tune({}))).toEqual(expect.arrayContaining([-0.3, -0.2]));
    expect(values(tune({ strength: 50 }, { ...song, key: { root: 0, scale: 'major' } }))).toEqual(expect.arrayContaining([-0.15, 0.4]));
    expect(() => tune({ to: 'key' })).toThrow(/has no key/);
    expect(() => tune({}, song, world as typeof heard)).toThrow(/analyze_sound/);
    expect(() => tune({}, tune({}))).toThrow(/in tune already/);
    expect(() => tune({}, song, heard, 'clip-notes')).toThrow(/holds notes/);
  });

  it('make the song fit a recording once its music is known', () => {
    const at = Array.from({ length: 20 }, (_, i) => 0.1 + i * 0.5), harmony = { chords: [{ root: 7, kind: 'maj' as const, at: 0.1, beat: 0, sure: 1 }], keys: [{ key: { root: 7, scale: 'major' as const }, score: 1 }], sure: true };
    const music = { sure: true, course: null!, ways: [{ beat: { bpm: 120, at, perBar: 4, first: 0, drift: 0, score: 1 }, harmony }] }, heard = { ...world, music: () => music };
    const fit = (more: object, w = heard, clip = 'clip-rec') => editSong(song, [{ op: 'useHeard', clip, ...more }], w).song, done = fit({});
    expect(done.tracks[0].clips.find(c => c.id === 'clip-rec')!.audio!.bpm).toBe(120);
    expect(done.chords!.some(c => c.root === 7)).toBe(true);
    expect(fit({ chords: false, key: 'none' })).not.toHaveProperty('chords');
    expect(() => fit({ bpm: 90 })).toThrow(/120.0/);
    expect(() => fit({}, world as typeof heard)).toThrow(/analyze_sound/);
    expect(() => fit({}, heard, 'clip-notes')).toThrow(/Only a recording/);
    expect(musicFacts(music)).toMatchObject({ tempo: '120.0 bpm (sure); others that fit: none', chordsByBar: 'G | % | % | % | %' });
  });

  it('write the drums of a recording over it once they are known', () => {
    const at = Array.from({ length: 21 }, (_, i) => i * 0.5), music = { sure: true, course: { secs: 10, hop: 0.01, starts: new Float32Array(1000), lows: new Float32Array(1000), toneHop: 0.05, tones: new Float32Array(200 * 66) }, ways: [{ beat: { bpm: 120, at, perBar: 4, first: 0, drift: 0, score: 1 }, harmony: { chords: [], keys: [], sure: false } }] };
    const hits = Array.from({ length: 10 }, (_, i) => ({ at: i, drum: 'kick' as const, vel: 0.8, by: 2 })), heard = { ...world, music: () => music, drums: () => hits };
    const run = (more: object, w = heard) => editSong(song, [{ op: 'addPart', clip: 'clip-rec', track: song.tracks[0].id, part: 'drums', ...more }], w);
    const done = run({}), made = done.song.tracks[0].clips.find(c => c.id === Object.values(done.made)[0])!;
    expect(made.start).toBe(song.tracks[0].clips.find(c => c.id === 'clip-rec')!.start);
    expect(new Set(made.notes.map(n => n.pitch))).toEqual(new Set([36]));
    expect(partFacts(music, hits)).toMatchObject({ drums: { kick: expect.stringContaining('X.......X.......') }, bass: 'none that stands out' });
    expect(() => run({ part: 'bass' })).toThrow(/No bass/);
    expect(() => run({ part: 'lead' })).toThrow(/“part”/);
    expect(() => run({}, world as typeof heard)).toThrow(/analyze_sound/);
    expect(() => run({ clip: 'clip-notes' })).toThrow(/holds notes/);
  });

  it('rebuild a recording as tracks from what is known of it', () => {
    const at = Array.from({ length: 21 }, (_, i) => i * 0.5), course = { secs: 10, hop: 0.01, starts: new Float32Array(1000), lows: new Float32Array(1000), toneHop: 0.05, tones: new Float32Array(200 * 66) };
    const music = { sure: true, course, ways: [{ beat: { bpm: 120, at, perBar: 4, first: 0, drift: 0, score: 1 }, harmony: { chords: [{ root: 7, kind: 'maj' as const, at: 0, beat: 0, sure: 1 }], keys: [], sure: true } }] };
    const hits = Array.from({ length: 10 }, (_, i) => ({ at: i, drum: 'kick' as const, vel: 0.8, by: 2 })), heard = { ...world, music: () => music, drums: () => hits };
    const run = (more: object = {}, w = heard) => editSong(song, [{ op: 'rebuild', clip: 'clip-rec', ...more }], w), done = run();
    expect(Object.keys(done.made)).toEqual(['Drums', 'Chords', 'group']);
    expect(done.song.tracks.filter(t => t.group === done.made.group)).toHaveLength(2);
    expect(done.changes[0].text).toMatch(/drums \(\d+ notes\).*Left out: bass/);
    expect(Object.keys(run({ parts: ['drums'] }).made)).toEqual(['Drums', 'group']);
    expect(() => run({ parts: ['voice'] })).toThrow(/“parts”/);
    expect(() => run({ parts: ['lead'] })).toThrow(/no voice stands out/);
    expect(() => run({}, world as typeof heard)).toThrow(/analyze_sound/);
  });

  it('let a recording follow the chords once its melody is known', () => {
    const note = (at: number, sung: number) => ({ at, secs: 0.9, pitch: sung, sung, vel: 1, sure: true });
    const heard = { ...world, melody: () => ({ notes: [note(0, 60), note(1, 64)], tuning: 0, slides: 0, heard: 10 }) };
    const over = { ...song, chords: [{ beat: 0, root: 0, kind: 'maj' as const }] }, op = (way: string) => [{ op: 'followChords', clips: ['clip-rec'], way }];
    const done = editSong(over, op('near'), heard).song, c = done.tracks[0].clips.find(x => x.id === 'clip-rec')!;
    expect(describeClip(c, done).follows).toMatch(/move as little as possible.*bent/);
    expect(editSong(done, op('off'), heard).song.tracks[0].clips.find(x => x.id === 'clip-rec')!.audio).toEqual(rec.audio);
    expect(() => editSong(over, op('near'), world)).toThrow(/analyze_sound/);
    expect(() => editSong(song, op('near'), heard)).toThrow(/no chords/);
  });

  it('fit a recording to the tempo, as guessed or told, and back', () => {
    const at = (ops: object[]) => editSong({ ...song, bpm: 90 }, ops, world).song;
    const clip = (s: typeof song) => s.tracks[0].clips.find(c => c.id === 'clip-rec')!;
    const told = clip(at([{ op: 'fitTempo', clip: 'clip-rec', beats: 6 }])); // the clip holds 8 beats at 90: 5⅓ seconds
    expect(told.audio!.bpm).toBeCloseTo(67.5);
    expect(told.length).toBeCloseTo(6);
    expect(describeClip(told, { ...song, bpm: 90 })).toMatchObject({ fittedToTempo: 'played at 67.5 bpm' });
    expect(clip(at([{ op: 'fitTempo', clip: 'clip-rec' }])).length).toBeCloseTo(8);
    expect(clip(at([{ op: 'fitTempo', clip: 'clip-rec', beats: 6 }, { op: 'fitTempo', clip: 'clip-rec', own: true }]))).toEqual(rec);
    expect(() => at([{ op: 'fitTempo', clip: 'clip-rec', beats: 40 }])).toThrow(/half to eight times/);
    expect(() => at([{ op: 'fitTempo', clip: 'clip-notes' }])).toThrow(/no recording/);
  });
});
