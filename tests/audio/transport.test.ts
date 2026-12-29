// The transport: notes reach their module at exact times, and end when they should. Then the sequencers,
// which step with the song while it plays, stop with it, and otherwise run as they always have.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import type { NoteReceiver } from '../../src/audio/noteReceiver';
import { TrackPlayer } from '../../src/audio/trackPlayer';
import { RATIOS } from '../../src/audio/clockRatio';
import { Transport } from '../../src/audio/transport';
import { engineId, followTrack, loopSong, makeClip, putClip, setTempo, songEnginePatch, songFromPatch, type Note, type Song } from '../../src/core/song';
import { deleteBeats, insertBeats } from '../../src/core/rearrange';
import { makeModule, sanitize } from '../../src/core/patch';
import type { ModType, Patch } from '../../src/core/types';
import { getDef } from '../../src/modules';
import { PRESETS } from '../../src/presets';
import { build as buildPreset, type M } from '../../src/presetKit';

/** A patch of modules, with cables written as in the presets, if any. */
const build = (mods: M[], cables = ''): Patch =>
  (cables ? buildPreset(mods, cables) : { modules: mods.map(([id, type, params]) => makeModule(type, id, params)), cables: [] });
const note = (pitch: number, start: number, length: number): Note => ({ pitch, start, length, vel: 1 });

describe('Transport', () => {
  let now: number, log: string[];
  let transport: Transport;
  const at = (t: number) => t.toFixed(3);
  /** Plays until time t, at the pace of the module clock. */
  const run = (t: number) => { for (; now < t - 1e-9; now += 0.025) transport.advance(now); };
  /** A song at 60 bpm, so a beat is a second, with one clip of notes. */
  const song = (notes: Note[], more: Partial<Song> = {}) => {
    const s = { ...setTempo(songFromPatch(voicePatch()), 60), ...more };
    return putClip(s, s.tracks[0].id, makeClip(0, 8, notes));
  };
  const load = (s: Song) => transport.setSong(s, songEnginePatch(s));

  beforeEach(() => {
    now = 0;
    log = [];
    const receiver: NoteReceiver = {
      noteOn: (n, _v, t, src) => void log.push(`+${n}@${at(t)} ${src}`),
      noteOff: (n, t) => void log.push(`-${n}@${at(t)}`),
      allOff: t => void log.push(`off@${at(t)}`),
      control: (kind, v, t) => void log.push(`${kind} ${v}@${at(t)}`),
    };
    transport = new Transport({ now: () => now, strip: () => ({ move: (kind, v, t) => void log.push(`${kind} ${v}@${at(t)}`) }), receiver: id => (id.endsWith('|keys') ? receiver : undefined) });
  });

  it('plays notes at exact times, from a moment after Play', () => {
    load(song([note(60, 0, 0.5), note(62, 1.03, 0.5)]));
    run(1);
    expect(log).toEqual([]);
    transport.play();
    run(4);
    expect(log).toEqual(['+60@1.050 track', '-60@1.550', '+62@2.080 track', '-62@2.580']);
  });

  it('ends a note before the same pitch starts again, and at once where two meet', () => {
    load(song([note(60, 0, 2), note(60, 1, 0.5), note(64, 1.5, 0.5)]));
    transport.play();
    run(3);
    expect(log).toEqual(['+60@0.050 track', '-60@1.050', '+60@1.050 track', '-60@1.550', '+64@1.550 track', '-64@2.050']);
  });

  it('tells which pitches sound now, not those it has only scheduled, until they end or the song stops', () => {
    const s = song([note(64, 0, 1), note(60, 0, 1), note(62, 1, 1), note(62, 2, 2)]), { id } = s.tracks[0];
    /** The pitches from time t on. */
    const heard = (t: number) => { run(t); return transport.pitchesNow(id); };
    load(s);
    expect(transport.pitchesNow(id)).toEqual([]);
    transport.play();
    expect([heard(0.025), heard(0.5), heard(1.5), heard(2.5)]).toEqual([[], [60, 64], [62], [62]]);
    expect(transport.pitchesNow('another')).toEqual([]);
    transport.stop();
    now += 0.2;
    expect(transport.pitchesNow(id)).toEqual([]);
  });

  it('tells where the playhead would rest, also while a passage plays elsewhere', () => {
    load(song([note(60, 2, 1)]));
    transport.seek(5);
    transport.playPassage({ from: 2, to: 4, loop: true });
    run(1);
    expect(transport.position()).toBeLessThan(4);
    expect(transport.restsAt).toBe(5);
    transport.stop();
    expect(transport.position()).toBe(5);
  });

  it('tells them for a passage that loops, too', () => {
    const s = song([note(60, 2, 1)]), { id } = s.tracks[0];
    load(s);
    transport.playPassage({ from: 2, to: 4, loop: true });
    const heard = [0.5, 1.5, 2.5, 3.5].map(t => { run(t); return transport.pitchesNow(id); });
    expect(heard).toEqual([[60], [], [60], []]);
  });

  it('begins a passage further on or before it, and goes round in it from then on', () => {
    load(song([note(60, 2, 1)]));
    const places = (at: number) => { transport.seek(at); transport.playPassage({ from: 2, to: 4, loop: true, at }); const t0 = now, x = [0.5, 1.5, 2.5, 3.5].map(t => { run(t0 + t); return transport.position(); }); transport.stop(); return [...x, transport.position()]; };
    const [inside, before] = [places(3), places(1)];
    expect(inside[0]).toBeCloseTo(3.45, 1);
    expect(inside.slice(1, 4).every(p => p >= 2 && p < 4)).toBe(true);
    expect(before[0]).toBeCloseTo(1.45, 1);
    expect(before[3]).toBeCloseTo(2.45, 1);
    expect([inside[4], before[4]]).toEqual([3, 1]);
  });

  it('follows other ends given to a looping passage: past them from their start, before them on into them', () => {
    load(song([note(60, 2, 1)]));
    const t0 = now, at = (t: number) => { run(t0 + t); return transport.position(); };
    transport.playPassage({ from: 0, to: 8, loop: true });
    expect(at(5.05)).toBeCloseTo(5, 1);
    transport.movePassage({ from: 1, to: 3 });
    const after = [0.6, 1.6, 2.6, 3.6].map(t => at(5.05 + t));
    expect(after.every(p => p >= 1 && p < 3)).toBe(true);
    transport.movePassage({ from: 5, to: 6 });
    expect(at(9.2)).toBeLessThan(5);
    expect([14, 14.5, 15].map(at).every(p => p >= 5 && p < 6)).toBe(true);
    expect(transport.playing).toBe(true);
    // Played once, it keeps the end it has
    transport.playPassage({ from: 0, to: 2 });
    transport.movePassage({ from: 4, to: 6 });
    expect(transport.passage).toMatchObject({ from: 0, to: 2 });
    transport.stop();
  });

  it('leaves no note sounding when bars are put in or taken out under it', () => {
    const s = song([note(60, 0, 6)]);
    for (const change of [(x: Song) => insertBeats(x, 4, 4), (x: Song) => deleteBeats(x, 0, 4)]) {
      log = [];
      transport.stop();
      transport.seek(0);
      load(s);
      transport.play();
      run(now + 2);
      load(change(s));
      run(now + 12);
      const on = log.filter(x => x.startsWith('+')).length, off = log.filter(x => x.startsWith('-')).length;
      expect(on, log.join()).toBeGreaterThan(0);
      expect(off, log.join()).toBe(on);
    }
  });

  it('moves the notes of a clip that follows the chords, and releases what it started when a chord changes meanwhile', () => {
    const s = song([note(60, 0, 2), note(60, 3, 0.5)], { chords: [{ beat: 0, root: 0, kind: 'maj' }] }), c = s.tracks[0].clips[0];
    const following = putClip(s, s.tracks[0].id, { ...c, follow: { way: 'shape', over: s.chords! } });
    load(following);
    transport.play();
    run(1);
    load({ ...following, chords: [{ beat: 0, root: 5, kind: 'maj' }] });
    run(4);
    expect(log).toEqual(['+60@0.050 track', '-60@2.050', '+65@3.050 track', '-65@3.550']);
  });

  it('goes at the tempo of each stretch, and tells when it changes', () => {
    load(song([note(60, 0, 1), note(62, 2, 1), note(64, 4, 1)], { tempos: [{ beat: 2, bpm: 120 }] }));
    const told: number[] = [];
    transport.subscribe(() => told.push(transport.bpm));
    transport.play();
    run(3.6);
    expect(log.filter(l => l.startsWith('+'))).toEqual(['+60@0.050 track', '+62@2.050 track', '+64@3.050 track']);
    expect(told).toEqual([60, 120]);
    // An ending that falls right after a tempo change is still found
    transport.stop();
    transport.seek(0);
    transport.play(0, 2.01);
    run(8);
    expect([transport.playing, transport.position()]).toEqual([false, 2.01]);
  });

  it('bends the notes with the lanes of the clips, and lets go of them when it stops', () => {
    const s = song([note(60, 0, 4)]);
    load({ ...s, tracks: [{ ...s.tracks[0], clips: [{ ...s.tracks[0].clips[0], lanes: { bend: [[1, 2]], vol: [[1, 0.5]] } }] }] });
    transport.play();
    run(1.5);
    // A lane taken away while it plays goes to rest at once
    load(s);
    run(2);
    expect(log.filter(l => /bend|vol/.test(l))).toEqual(['bend 0@0.050', 'bend 0@0.050', 'vol 1@0.050', 'vol 1@0.050', 'bend 2@1.050', 'vol 0.5@1.050', 'bend 0@1.595', 'vol 1@1.595']);
    log.length = 0;
    load({ ...s, tracks: [{ ...s.tracks[0], clips: [{ ...s.tracks[0].clips[0], lanes: { bend: [[1, 2]], vol: [[1, 0.5]] } }] }] });
    transport.stop();
    // The volume waits until what rings on has died away
    const [bend, vol] = log.filter(l => /bend|vol/.test(l)).slice(-2).map(l => +l.split('@')[1]);
    expect(vol - bend).toBeCloseTo(2.5, 2);
  });

  it('stops by itself at the beat asked for, once everything up to it has played', () => {
    load(song([note(60, 1, 5), note(62, 2, 1), note(64, 2.01, 1)]));
    transport.play(0, 2);
    run(2);
    expect(transport.playing).toBe(true);
    run(3);
    expect(transport.playing).toBe(false);
    expect(transport.position()).toBe(2);
    expect(log).toEqual(['+60@1.050 track', '-60@2.050', 'off@2.075']);
    // The next Play goes on as ever
    transport.play();
    run(6);
    expect(transport.playing).toBe(true);
  });

  it('stops by itself after the bar the last clip ends in, and is then at the end', () => {
    const s = song([]);
    load({ ...s, tracks: s.tracks.map(t => ({ ...t, clips: [makeClip(0, 1.5, [note(60, 0, 1)])] })) });
    expect(transport.atEnd).toBe(false);
    transport.play();
    run(4);
    expect(transport.playing).toBe(true); // the clip is over, its bar is not
    run(4.2);
    expect(transport.playing).toBe(false);
    expect(transport.position()).toBe(4);
    expect(transport.atEnd).toBe(true);
  });

  it('plays on past the last bar in a song without clips, in a loop, and while recording', () => {
    const s = song([note(60, 0, 1)]), bare = { ...s, tracks: s.tracks.map(t => ({ ...t, clips: [] })) };
    let recording = false;
    transport = new Transport({ now: () => now, receiver: () => undefined, recording: () => recording });
    const after = (next: Song, seconds: number) => {
      load(next);
      transport.stop();
      transport.seek(0);
      transport.play();
      run(now + seconds);
      return transport.playing;
    };
    expect(after(bare, 20)).toBe(true);
    expect(after({ ...s, loop: { start: 6, end: 8 } }, 20)).toBe(true);
    recording = true;
    expect(after(s, 20)).toBe(true);
    recording = false;
    expect(after(s, 20)).toBe(false);
  });

  it('ends held notes where the loop goes round, and plays it again', () => {
    load(song([note(60, 1, 5)], { loop: { start: 0, end: 2 } }));
    transport.play();
    run(4);
    expect(log).toEqual(['+60@1.050 track', '-60@2.050', '+60@3.050 track', '-60@4.050']);
    expect(transport.position()).toBeCloseTo(1.95);
  });

  it('plays on past a loop that is switched off', () => {
    load(song([note(60, 3, 1)], { loop: { start: 0, end: 2, off: true } }));
    transport.play();
    run(4);
    expect(log[0]).toBe('+60@3.050 track');
  });

  it('follows a change of tempo from where it is', () => {
    const s = song([note(60, 2, 1)]);
    load(s);
    transport.play();
    run(1);
    load(setTempo(s, 120));
    run(3);
    // Beats up to 1.07 were already scheduled (the last tick was at 0.975), the rest go twice as fast
    expect(log[0]).toBe(`+60@${at(1.095 + (2 - 1.045) / 2)} track`);
  });

  it('stops where it is, releases every note after the last one scheduled, and plays on from there', () => {
    load(song([note(60, 0, 4), note(62, 2, 1)]));
    transport.play();
    run(1);
    transport.stop();
    const beat = transport.position();
    expect(beat).toBeCloseTo(0.95);
    expect(log[1]).toMatch(/^off@1\.0/);
    run(3);
    expect(log).toHaveLength(2);
    expect(transport.position()).toBe(beat);
    transport.play();
    run(6);
    expect(log[2]).toBe(`+62@${at(3.05 + 2 - beat)} track`);
  });

  it('moves the playhead, also while playing', () => {
    load(song([note(60, 4, 1)]));
    transport.play();
    run(1);
    transport.seek(4);
    expect(transport.position()).toBe(4);
    run(1.5);
    expect(log.filter(l => l[0] === '+')).toHaveLength(1);
    transport.seek(-3);
    expect(transport.position()).toBe(0);
  });

  describe('playing a passage', () => {
    it('plays it once, whatever the song loops, and puts the playhead back', () => {
      load(song([note(60, 0, 1), note(62, 2, 5), note(64, 4, 1)], { loop: { start: 0, end: 3 } }));
      transport.seek(1);
      transport.playPassage({ from: 2, to: 4 });
      expect([transport.position(), transport.loop]).toEqual([2, undefined]);
      run(4);
      expect(log.slice(1, 3)).toEqual(['+62@0.050 track', '-62@2.050']);
      expect(log.filter(l => l[0] === '+')).toHaveLength(1);
      expect([transport.playing, transport.passage, transport.position(), transport.atEnd]).toEqual([false, undefined, 1, false]);
      expect(transport.loop).toMatchObject({ start: 0, end: 3 });
    });

    it('leaves the song to play on as ever, to its own end', () => {
      load(song([note(60, 7, 1)]));
      transport.playPassage({ from: 0, to: 1 });
      run(2);
      transport.play();
      run(11);
      expect(log).toContain('+60@9.050 track');
      expect([transport.playing, transport.position(), transport.atEnd]).toEqual([false, 8, true]);
    });

    it('takes over from the song, after its notes have ended, and is ended by moving the playhead', () => {
      load(song([note(60, 0, 4)]));
      transport.play();
      run(1);
      const beat = transport.position();
      log = [];
      transport.playPassage({ from: 0, to: 4 });
      run(1.5);
      const [off, on] = log.map(l => +l.split('@')[1].split(' ')[0]);
      expect(on).toBeGreaterThanOrEqual(off);
      transport.stop();
      expect(transport.position()).toBe(beat);
      transport.playPassage({ from: 0, to: 4 });
      transport.seek(6);
      expect([transport.playing, transport.position()]).toEqual([false, 6]);
    });

    it('repeats it while it loops, and ends after the round in which that is switched off', () => {
      load(song([note(60, 2, 1)]));
      transport.playPassage({ from: 2, to: 4, loop: true });
      run(4.5);
      expect(log.filter(l => l[0] === '+')).toEqual(['+60@0.050 track', '+60@2.050 track', '+60@4.050 track']);
      transport.loopPassage(false);
      run(6.5);
      expect(log.filter(l => l[0] === '+')).toHaveLength(3);
      expect([transport.playing, transport.position()]).toEqual([false, 0]);
    });

    it('starts to loop when that is switched on while it plays', () => {
      load(song([note(60, 0, 1)]));
      transport.playPassage({ from: 0, to: 2 });
      run(1);
      transport.loopPassage(true);
      run(3);
      expect(log.filter(l => l[0] === '+')).toEqual(['+60@0.050 track', '+60@2.050 track']);
      transport.stop();
    });
  });

  it('goes on from the start of its loop once that is elsewhere than where it is, but may be moved out of it', () => {
    const s = song([note(60, 0, 1), note(62, 6, 1)]);
    load(loopSong(s, 0, 8));
    transport.play();
    run(5);
    transport.setSong(loopSong(s, 0, 2), songEnginePatch(loopSong(s, 0, 2)));
    run(5.5);
    expect(transport.position()).toBeLessThan(2);
    transport.seek(5);
    load({ ...loopSong(s, 0, 2), bpm: 60 }); // another change of the song
    run(6.5);
    expect(transport.position()).toBeGreaterThan(5);
    load(loopSong(s, 20, 24));
    run(7);
    expect(transport.position()).toBeGreaterThanOrEqual(20 - 0.1);
    expect(transport.position()).toBeLessThan(24);
    transport.stop();
  });

  it('has its playhead go to the nearest place in a loop that is made or switched on elsewhere, while it stands still', () => {
    const s = song([note(60, 0, 1)]);
    load(s);
    const after = (from: number, next: Song) => { load(s); transport.seek(from); load(next); return transport.position(); };
    expect(after(1, loopSong(s, 4, 6))).toBe(4);
    expect(after(7, loopSong(s, 4, 6))).toBe(6);
    expect(after(5, loopSong(s, 4, 6))).toBe(5);
    const off = { ...s, loop: { start: 4, end: 6, off: true } };
    expect(after(1, off)).toBe(1);
    load(loopSong(s, 4, 6));
    expect(transport.position()).toBe(4);
    transport.seek(1);
    load(loopSong(s, 4, 6));
    expect(transport.position()).toBe(1);
  });

  it('keeps its place over a restart of the audio, whose clock starts again from zero', () => {
    load(song([note(60, 4, 1)]));
    transport.play();
    run(3);
    const beat = transport.position();
    transport.contextLost();
    now = 0;
    run(2);
    expect(transport.playing).toBe(true);
    expect(log).toEqual([`+60@${at(0.05 + 4 - beat)} track`]);
  });
});

describe('sequencers in a song', () => {
  let Engine: typeof EngineType;
  beforeAll(async () => {
    installFakeAudio();
    ({ Engine } = await import('../../src/audio/Engine'));
  });

  /** An engine playing a patch as a song at 60 bpm, so a sixteenth is 0.25 s, recording every gate sent. */
  function playing(patch: Patch, change = (s: Song) => s) {
    const engine = new Engine(), s = change(setTempo(songFromPatch(patch), 60));
    const gates: { m: string; p: string; on: boolean; t: number }[] = [];
    const emit = engine.emitGate.bind(engine);
    engine.emitGate = (m, p, on, t, v) => { gates.push({ m: m.split('|')[1], p, on, t }); emit(m, p, on, t, v); };
    engine.syncSong(s);
    const ctx = engine.ctx as unknown as FakeContext;
    const run = (seconds: number) => {
      const end = ctx.currentTime + seconds;
      for (; ctx.currentTime < end - 1e-9; ctx.currentTime += 0.025) engine.tick();
    };
    /** When a jack's gates rose, to the millisecond, and forgets them. */
    const rises = (m: string, p: string) => {
      const r = gates.filter(g => g.m === m && g.p === p && g.on).map(g => Math.round(g.t * 1000) / 1000);
      gates.length = 0;
      return r;
    };
    return { engine, s, run, rises, transport: engine.transport, id: (m: string) => engineId(s.tracks[0].id, m) };
  }

  const ALL_ON = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['g' + i, 1]));
  const seq8 = (run: number) => build([['seq', 'seq', { run, bpm: 120, ...ALL_ON }]]);
  /** Puts a note on the track that lasts all the while, so that its sequencers play in the song. */
  const longNote = (s: Song) => putClip(s, s.tracks[0].id, makeClip(0, 64, [note(60, 0, 64)]));

  it('run at their own tempo, as ever, until the song plays', () => {
    const { run, rises } = playing(seq8(1));
    run(1);
    const r = rises('seq', 'gate');
    expect(r.slice(0, 3)).toEqual([0.05, 0.175, 0.3]);
  });

  it('step with the song while it plays, and stop with it', () => {
    const { run, rises, transport } = playing(seq8(1), longNote);
    run(1);
    rises('seq', 'gate');
    transport.play();
    run(1);
    expect(rises('seq', 'gate')).toEqual([1.05, 1.3, 1.55, 1.8, 2.05]);
    transport.stop();
    run(1);
    expect(rises('seq', 'gate')).toEqual([]);
  });

  it('step in a passage of the song', () => {
    const { run, rises, transport } = playing(seq8(1), longNote);
    transport.playPassage({ from: 0, to: 1 });
    run(1.5);
    expect(rises('seq', 'gate')).toEqual([0.05, 0.3, 0.55, 0.8]);
  });

  it('run by themselves again once Run is switched off and on', () => {
    const { engine, s, run, rises, transport } = playing(seq8(1));
    transport.play();
    run(1);
    transport.stop();
    run(0.5);
    rises('seq', 'gate');
    for (const on of [0, 1]) {
      engine.syncSong({ ...s, tracks: [{ ...s.tracks[0], instrument: seq8(on) }] });
      run(0.5);
    }
    expect(rises('seq', 'gate').length).toBeGreaterThan(2);
  });

  /** Puts a clip with a note over the second beat on the track. */
  const oneNote = (s: Song) => putClip(s, s.tracks[0].id, makeClip(0, 4, [note(60, 1, 1)]));

  it('step only while a note lasts where nothing else plays the notes, whatever their Run says', () => {
    for (const on of [0, 1]) {
      const { run, rises, transport } = playing(seq8(on), oneNote);
      transport.play();
      run(3.5);
      expect(rises('seq', 'gate'), `Run ${on}`).toEqual([1.05, 1.3, 1.55, 1.8]);
    }
  });

  it('run while a key is held, at their own tempo or in step with the song, and what is held is told as played', () => {
    const { engine, s, run, rises, transport } = playing(seq8(0)), { id } = s.tracks[0], player = new TrackPlayer(engine, 'live');
    run(0.5);
    expect(rises('seq', 'gate')).toEqual([]);
    player.on(id, 60, 1);
    expect([...engine.held.of(id)]).toEqual([60]);
    run(0.5);
    expect(rises('seq', 'gate').slice(0, 3)).toEqual([0.55, 0.675, 0.8]);
    player.off(60);
    expect(engine.held.of(id).size).toBe(0);
    run(0.5);
    expect(rises('seq', 'gate')).toEqual([]);
    transport.play(); // at 1.55
    run(0.6);
    expect(rises('seq', 'gate')).toEqual([]);
    player.on(id, 60, 1);
    run(0.5);
    expect(rises('seq', 'gate')).toEqual([2.3, 2.55]);
    player.off(60);
    run(1);
    expect(rises('seq', 'gate')).toEqual([]);
  });

  it('are not run by the keys of an instrument that plays them', () => {
    const p = seq8(0), { engine, s, run, rises } = playing({ ...p, modules: [...p.modules, makeModule('keys', 'keys')] });
    new TrackPlayer(engine, 'live').on(s.tracks[0].id, 60, 1);
    run(0.5);
    expect(rises('seq', 'gate')).toEqual([]);
  });

  it('are moved by the note that runs them where SEQ-8 is told so, and by its knob', () => {
    const flat = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['p' + i, 0]));
    const volts = (track: number) => {
      const p = build([['seq', 'seq', { run: 0, trans: 12, track, ...ALL_ON, ...flat }]]);
      const { engine, run, transport, id } = playing(p, s => putClip(s, s.tracks[0].id, makeClip(0, 4, [note(63, 0, 1), note(66, 1, 1), note(72, 1, 1)])));
      const at = (t: number) => engine.get(id('seq'))!.plannedVolts('voct', 0, t);
      transport.play();
      run(0.9);
      const first = at(0.9);
      run(0.5);
      return [first, at(1.4)];
    };
    expect(volts(0)).toEqual([1, 1]);
    expect(volts(1)).toEqual([1.25, 1.5]);
  });

  /** Each sequencer with an output that has a gate on every step it plays, if not on each sixteenth. */
  const EACH: [string, string, Record<string, number>][] = [['seq', 'gate', ALL_ON], ['seq3', 'trig', {}], ['clock', 'x4', {}], ['euclid', 'out1', {}], ['trigs', 'a', { a0: 1, len: 1 }]];
  const first = (type: string, want: string) => getDef(type as ModType).outputs.find(o => o.id === want)?.id ?? getDef(type as ModType).outputs[0].id;

  it('play a KIT that is patched to them, whose drums the notes then do not strike', () => {
    const { run, rises, transport, engine, s } = playing(PRESETS.find(p => p.name === 'Radio drums')!.patch, oneNote), kit = engine.get(engineId(s.tracks[0].id, 'kit')) as unknown as NoteReceiver;
    expect([engine.transport.leavesNotes(engineId(s.tracks[0].id, 'kit')), playing(PRESETS.find(p => p.name === 'GM drum kit')!.patch).transport.leavesNotes(engineId(s.tracks[0].id, 'kit'))]).toEqual([true, false]);
    let struck = 0;
    kit.noteOn = () => { struck++; };
    transport.play();
    run(3.5);
    expect(rises('trigs', 'o3')).toEqual([1.05, 1.55]); // the hi-hat on every eighth
    expect(struck).toBe(0);
  });

  it('are silent in the song on a track without notes, and play where there is one, whatever their Run says', () => {
    for (const [type, out, params] of EACH) for (const on of [0, 1]) {
      const p = build([['m', type as ModType, { ...params, run: on }]]), gate = first(type, out);
      const none = playing(p), one = playing(p, oneNote);
      for (const x of [none, one]) { x.transport.play(); x.run(3.5); }
      expect(none.rises('m', gate), `${type}, Run ${on}`).toEqual([]);
      const r = one.rises('m', gate);
      expect(r[0], `${type}, Run ${on}`).toBe(1.05);
      expect(r[r.length - 1], `${type}, Run ${on}`).toBeLessThan(2.05);
    }
  });

  it('go by their Run on an effect track, which has no notes to give', () => {
    const p = seq8(1), { run, rises, transport } = playing({ ...p, modules: [...p.modules, makeModule('return', 'ret')] });
    transport.play();
    run(1);
    expect(rises('seq', 'gate').length).toBe(5);
  });

  it('are moved in the same way where they are a SEQ-3x8 or a TURING, clocked or not', () => {
    /** A module after a second under a note at C5. */
    const after = (p: Patch, m: string) => {
      const { engine, run, transport, id } = playing(p, s => putClip(s, s.tracks[0].id, makeClip(0, 4, [note(72, 0, 4)])));
      transport.play();
      run(1);
      return engine.get(id(m))!;
    };
    const flat = Object.fromEntries(Array.from({ length: 8 }, (_, i) => ['a' + i, 0]));
    for (const cable of ['', 'clk.x4>q.clk']) {
      const p = build([['clk', 'clock', {}], ['q', 'seq3', { ...flat, trans: 6, track: 1, run: 1 }]], cable);
      expect(after(p, 'q').plannedVolts('cv1', 0, 1), `cable ${cable}`).toBeCloseTo(1.5);
      expect(after(p, 'q').plannedVolts('cv3', 0, 1), 'the other rows stay').toBeLessThanOrEqual(2);
    }
    const p = build([['clk', 'clock', {}], ['tur', 'turing', { range: 0, trans: -6, track: 1 }]], 'clk.x4>tur.clk');
    expect((after(p, 'tur') as unknown as { volts(): number }).volts()).toBeCloseTo(0.5);
  });

  it('follow the note of a TRACK IN beside them, from the song or held by hand, and stay where they were saved without the button', () => {
    const bare = PRESETS.find(p => p.name === 'Acid sequence')!.patch, gated = build([['trk', 'trackin'], ['seq', 'seq', { ...bare.modules.find(m => m.type === 'seq')!.params, run: 1 }], ['env', 'adsr']], 'trk.gate>env.gate seq.gate>env.gate'), lowest = (patch: Patch, byHand: boolean) => {
      const { engine, s, run, transport, id } = playing(patch, x => (byHand ? x : putClip(x, x.tracks[0].id, makeClip(0, 4, [note(62, 0, 4)]))));
      if (byHand) new TrackPlayer(engine, 'live').on(s.tracks[0].id, 62, 1);
      transport.play();
      run(1);
      return Math.min(...Array.from({ length: 9 }, (_, i) => engine.get(id('seq'))!.plannedVolts('voct', 0, 0.2 + i / 10) ?? 9)) * 12;
    };
    expect(lowest(gated, false)).toBeCloseTo(2);
    expect(lowest(gated, true)).toBeCloseTo(2);
    const old = sanitize({ ...gated, modules: gated.modules.map(({ params: { track: _, ...params }, ...m }) => ({ ...m, params })) })!;
    expect(lowest(old, false)).toBeCloseTo(0);
  });

  it('are stepped by a clock patched into SEQ-8, whatever Run and the song say, from step 1 again at a reset', () => {
    const { run, rises, transport, engine, id } = playing(build([['trk', 'trackin', { rate: 1 }], ['seq', 'seq', { ...ALL_ON, len: 0.5, p0: 0, p1: 1, p2: 2, p3: 3, p4: 4, p5: 5, p6: 6, p7: 7 }]], 'trk.clk>seq.clk trk.reset>seq.reset'), s => ({ ...longNote(s), loop: { start: 0, end: 2 } }));
    transport.play();
    run(1.9);
    const at = rises('seq', 'gate'), pitch = (t: number) => Math.round(engine.get(id('seq'))!.plannedVolts('voct', 0, t)! * 12);
    expect(at.length).toBe(4);
    at.slice(1).forEach((t, i) => expect(t - at[i]).toBeCloseTo(0.5));
    expect(at.map(t => pitch(t + 0.01))).toEqual([0, 1, 2, 3]);
    run(0.6);
    expect(rises('seq', 'gate').map(t => pitch(t + 0.01))[0]).toBe(0); // the loop has begun again
  });

  it('close a clocked gate after its share of the step', () => {
    const engine = playing(build([['trk', 'trackin', { rate: 1 }], ['seq', 'seq', { ...ALL_ON, len: 0.5 }]], 'trk.clk>seq.clk'), longNote), closes: number[] = [];
    const emit = engine.engine.emitGate.bind(engine.engine);
    engine.engine.emitGate = (m, p, on, t, v) => { if (m === engine.id('seq') && !on) closes.push(t); emit(m, p, on, t, v); };
    engine.transport.play();
    engine.run(1.9);
    const opens = engine.rises('seq', 'gate');
    expect(closes[1] - opens[1]).toBeCloseTo(0.25);
    expect(closes[2] - opens[2]).toBeCloseTo(0.25);
  });

  it('go on running on notes with a TRACK IN patched for their pitch alone, and tell once of a key held', () => {
    const patch = build([['trk', 'trackin'], ['seq', 'seq', { ...ALL_ON, track: 0 }]], 'trk.voct>seq.offs');
    const drawn = playing(patch, x => putClip(x, x.tracks[0].id, makeClip(0, 4, [note(62, 0, 1)])));
    drawn.transport.play();
    drawn.run(2);
    expect(drawn.rises('seq', 'gate')).toHaveLength(4);
    const held = playing(patch), told: number[] = [], tell = held.engine.notePlayed.bind(held.engine);
    held.engine.notePlayed = (m, p, vel, t) => { if (vel > 0) told.push(p); tell(m, p, vel, t); };
    new TrackPlayer(held.engine, 'live').on(held.s.tracks[0].id, 62, 1);
    held.run(1);
    expect(told).toEqual([62]);
    expect(held.rises('seq', 'gate').length).toBeGreaterThan(3);
    expect(held.engine.get(held.id('seq'))!.plannedVolts('voct', 0, 0.2)! * 12 % 12).toBeCloseTo(2);
  });

  it('go by the notes with Run off, and all the time with Run on, beside a TRACK IN that plays the notes', () => {
    const { patch } = PRESETS.find(p => p.name === 'Gated acid')!, withRun = (on: number) => ({ ...patch, modules: patch.modules.map(m => (m.id === 'seq' ? { ...m, params: { ...m.params, run: on } } : m)) });
    const steps = [0, 1].map(on => {
      const { run, rises, transport } = playing(withRun(on), x => putClip(x, x.tracks[0].id, makeClip(0, 8, [note(66, 0, 2), note(66, 4, 2)])));
      transport.play();
      run(7.9);
      return { seq: rises('seq', 'gate').length };
    });
    expect(steps[0].seq).toBe(14); // two notes of eight steps, one of which is off
    expect(steps[1].seq).toBe(28);
    const held = playing(withRun(0));
    new TrackPlayer(held.engine, 'live').on(held.s.tracks[0].id, 66, 1);
    held.run(1);
    expect(held.rises('seq', 'gate').length).toBeGreaterThan(3);
  });

  it('tell what runs them, for the light on Run', () => {
    const by = (p: { engine: InstanceType<typeof EngineType>; id(m: string): string }) => (p.engine.get(p.id('seq')) as unknown as { ranBy(): string | undefined }).ranBy();
    const drawn = playing(seq8(0), x => putClip(x, x.tracks[0].id, makeClip(0, 4, [note(60, 1, 1)])));
    drawn.run(0.1);
    expect(by(drawn)).toBeUndefined();
    drawn.transport.play();
    drawn.run(0.5);
    expect(by(drawn)).toBeUndefined();
    drawn.run(1);
    expect(by(drawn)).toBe('notes');
    const free = playing(seq8(1));
    free.run(0.1);
    expect(by(free)).toBe('run');
    const held = playing(seq8(0));
    new TrackPlayer(held.engine, 'live').on(held.s.tracks[0].id, 60, 1);
    held.run(0.1);
    expect(by(held)).toBe('notes');
    const clocked = playing(build([['clk', 'clock', { run: 1 }], ['seq', 'seq', ALL_ON]], 'clk.x4>seq.clk'));
    clocked.run(0.5);
    expect(by(clocked)).toBe('clock');
  });

  it('keep their place behind a clock where the track has no notes', () => {
    const hits = (...at: number[]) => (s: Song) => putClip(s, s.tracks[0].id, makeClip(0, 16, at.map(b => note(60, b, 0.25))));
    const steps = Object.fromEntries(Array.from({ length: 16 }, (_, s) => [`c0_${s}`, [0, 4, 6, 8].includes(s) ? 1 : 0]));
    for (const [cables, ...more] of [['clk.x4>grid.clk'], ['clk.x4>div.clk div.o1>grid.clk', ['div', 'div', { r1: RATIOS.indexOf(1) }]], ['trk.clk>grid.clk', ['trk', 'trackin']]] as [string, ...M[]][]) {
      const { run, rises, transport } = playing(build([['clk', 'clock'], ['grid', 'trigs', steps], ...more], cables), hits(1, 2, 3));
      run(0.1);
      transport.play();
      run(4);
      // Beats 1 and 2 are steps 4 and 8, which are lit; beat 3 is step 12, which is not
      expect(rises('grid', 'o1'), cables).toEqual([1.15, 2.15]);
    }
  });

  it('run a SEQ-3x8 by notes and held keys beside a clock that never rests, whatever its Run says', () => {
    const clocked = build([['lfo', 'lfo'], ['seq', 'seq3']], 'lfo.sqr>seq.clk');
    const { run, rises, transport, engine, s } = playing(clocked, x => putClip(x, x.tracks[0].id, makeClip(0, 8, [note(60, 1, 1)]))), seq = engine.get(engineId(s.tracks[0].id, 'seq')) as unknown as { receiveGate(p: string, on: boolean, t: number): void; ranBy(): string | undefined };
    run(0.1);
    /** A clock from elsewhere, at time t. */
    const clock = (t: number) => { seq.receiveGate('clk', true, t); seq.receiveGate('clk', false, t + 0.01); };
    clock(0.12);
    expect(rises('seq', 'clk')).toEqual([]);
    const player = new TrackPlayer(engine, 'live');
    player.on(s.tracks[0].id, 60, 1);
    run(0.05);
    clock(0.2);
    expect(seq.ranBy()).toBe('notes');
    expect(rises('seq', 'clk')).toEqual([0.2]);
    player.allOff();
    transport.play();
    run(0.1);
    rises('seq', 'clk');
    const now = () => (engine.ctx as unknown as FakeContext).currentTime;
    run(0.5);
    clock(now());
    expect(rises('seq', 'clk')).toEqual([]);
    run(0.9);
    clock(now());
    expect(rises('seq', 'clk').length).toBe(1);
  });

  it('clock what TRACK IN clocks while a key is held, with the song stopped', () => {
    const { run, rises, engine, s } = playing(PRESETS.find(p => p.name === 'Gated bells')!.patch), player = new TrackPlayer(engine, 'live');
    run(1);
    expect(rises('trk', 'clk')).toEqual([]);
    player.on(s.tracks[0].id, 60, 1);
    run(2.5);
    const r = rises('trk', 'clk');
    expect(r.length).toBe(6); // two ticks to the beat, at the tempo of the song
    expect(r[1] - r[0]).toBeCloseTo(0.5);
    player.allOff();
    run(2);
    expect(rises('trk', 'clk')).toEqual([]);
  });

  it('have the chord of the song to patch, ahead of time', () => {
    const { engine, run, transport, id } = playing(build([['trk', 'trackin'], ['vco', 'vco']], 'trk.root>vco.voct'), s => ({ ...s, chords: [{ beat: 0, root: 9, kind: 'min' as const }, { beat: 1, root: 5, kind: 'maj' as const }] }));
    const root = (t: number) => Math.round(engine.get(id('trk'))!.plannedVolts('root', 0, t)! * 12);
    run(0.1);
    expect(root(0.1)).toBe(9);
    transport.play();
    run(1.5);
    expect(root(1.4)).toBe(5);
    transport.stop();
    transport.seek(0);
    run(0.1);
    expect(root(1.6)).toBe(9);
  });

  it('have the CLOCK that runs them do so', () => {
    const { run, rises, transport } = playing(build([['clk', 'clock', { run: 1 }], ['tr', 'trigs', { len: 1, a0: 1 }]], 'clk.x4>tr.clk'), oneNote);
    transport.play();
    run(3.5);
    expect(rises('clk', 'x4')).toEqual([1.05, 1.3, 1.55, 1.8]);
  });

  it('go on through the song beside a keyboard, which plays the notes', () => {
    const p = seq8(1), { run, rises, transport } = playing({ ...p, modules: [...p.modules, makeModule('keys', 'keys')] }, oneNote);
    transport.play();
    run(1);
    expect(rises('seq', 'gate')).toEqual([0.05, 0.3, 0.55, 0.8, 1.05]);
  });

  it('stay silent in a song while their Run is off', () => {
    const { run, rises, transport } = playing(seq8(0));
    transport.play();
    run(1);
    expect(rises('seq', 'gate')).toEqual([]);
  });

  it('keep their own tempo on a track that does not follow the song, playing or not', () => {
    const { run, rises, transport } = playing(seq8(1), s => followTrack(s, s.tracks[0].id, false));
    transport.play();
    run(1);
    transport.stop();
    run(1);
    const r = rises('seq', 'gate');
    expect(r.length).toBeGreaterThan(15);
    expect(r[1] - r[0]).toBeCloseTo(0.125);
  });

  it('start at the step they would have reached', () => {
    const { engine, run, transport, id } = playing(build([['trigs', 'trigs', { run: 1 }], ['euclid', 'euclid', { run: 1, len1: 16 }], ['seq3', 'seq3', { run: 1 }]]), longNote);
    transport.seek(5.5); // step 22: 6 of 16, and of 8
    transport.play();
    run(0.2);
    expect(engine.get<never>(id('trigs')) && (engine.get(id('trigs')) as unknown as { current(): number }).current()).toBe(6);
    expect((engine.get(id('euclid')) as unknown as { current(): number[] }).current()[0]).toBe(6);
    expect((engine.get(id('seq3')) as unknown as { current(): number }).current()).toBe(6);
  });

  it('give CLOCK the song’s beat, and what it clocks with it', () => {
    const { run, rises, transport } = playing(build([['clock', 'clock', { run: 1, bpm: 200 }], ['seq3', 'seq3', { run: 1 }]], 'clock.x4>seq3.clk'), longNote);
    run(0.5);
    transport.seek(3);
    transport.play();
    rises('clock', 'x1');
    run(1.9);
    expect(rises('clock', 'x1')).toEqual([0.55, 1.55]);
    run(1);
    const steps = rises('seq3', 'clk');
    expect(steps.length).toBeGreaterThan(2);
    expect(steps[1] - steps[0]).toBeCloseTo(0.25);
  });

  it('let a patched clock win over the song', () => {
    const { run, rises, transport } = playing(build([['lfo', 'lfo'], ['euclid', 'euclid', { run: 1, hits1: 16 }], ['trigs', 'trigs', { run: 1 }]], 'lfo.sqr>euclid.clk lfo.sqr>trigs.clk'));
    transport.play();
    run(1);
    expect([...rises('euclid', 'out1'), ...rises('trigs', 'o1')]).toEqual([]);
  });

  it('get Clock and Run from TRACK IN, only while the song plays', () => {
    const { run, rises, transport } = playing(build([['trk', 'trackin', { rate: 1 }]]));
    run(0.5);
    expect(rises('trk', 'clk')).toEqual([]);
    transport.play();
    run(1);
    expect(rises('trk', 'clk')).toEqual([0.55, 1.05, 1.55]);
    transport.stop();
    run(0.5);
    transport.play();
    run(0.5);
    expect(rises('trk', 'run')).toHaveLength(1);
  });

  it('hear the track’s notes through TRACK IN', () => {
    const patch = build([['keys', 'keys'], ['trk', 'trackin'], ['env', 'adsr']], 'trk.gate>env.gate keys.gate>env.gate');
    const { run, rises, transport, engine, id } = playing(patch, s => putClip(s, s.tracks[0].id, makeClip(0, 4, [note(60, 0.5, 0.25)])));
    transport.play();
    run(1);
    expect(rises('trk', 'gate')).toEqual([0.55]);
    expect((engine.get(id('keys')) as unknown as { gateOpen(): boolean }).gateOpen()).toBe(false);
    expect((engine.get(id('trk')) as unknown as { gateOpen(): boolean }).gateOpen()).toBe(false);
  });
});
