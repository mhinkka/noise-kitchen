// The transport: notes reach their module at exact times, and end when they should. Then the sequencers,
// which step with the song while it plays, stop with it, and otherwise run as they always have.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import { voicePatch } from '../fixtures';
import type { Engine as EngineType } from '../../src/audio/Engine';
import type { NoteReceiver } from '../../src/audio/noteReceiver';
import { Transport } from '../../src/audio/transport';
import { engineId, followTrack, loopSong, makeClip, putClip, setTempo, songEnginePatch, songFromPatch, type Note, type Song } from '../../src/core/song';
import { deleteBeats, insertBeats } from '../../src/core/rearrange';
import { makeModule } from '../../src/core/patch';
import type { Patch } from '../../src/core/types';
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

  it('goes on from the start of its loop once that ends sooner than where it is, but not if it was past the loop', () => {
    const s = song([note(60, 0, 1), note(62, 6, 1)]);
    load(loopSong(s, 0, 8));
    transport.play();
    run(5);
    transport.setSong(loopSong(s, 0, 2), songEnginePatch(loopSong(s, 0, 2)));
    run(5.5);
    expect(transport.position()).toBeLessThan(2);
    transport.seek(5);
    transport.setSong(loopSong(s, 0, 3), songEnginePatch(loopSong(s, 0, 3)));
    run(6.5);
    expect(transport.position()).toBeGreaterThan(5);
    transport.stop();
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

  it('run at their own tempo, as ever, until the song plays', () => {
    const { run, rises } = playing(seq8(1));
    run(1);
    const r = rises('seq', 'gate');
    expect(r.slice(0, 3)).toEqual([0.05, 0.175, 0.3]);
  });

  it('step with the song while it plays, and stop with it', () => {
    const { run, rises, transport } = playing(seq8(1));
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
    const { run, rises, transport } = playing(seq8(1));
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
    const { engine, run, transport, id } = playing(build([['trigs', 'trigs', { run: 1 }], ['euclid', 'euclid', { run: 1, len1: 16 }], ['seq3', 'seq3', { run: 1 }]]));
    transport.seek(5.5); // step 22: 6 of 16, and of 8
    transport.play();
    run(0.2);
    expect(engine.get<never>(id('trigs')) && (engine.get(id('trigs')) as unknown as { current(): number }).current()).toBe(6);
    expect((engine.get(id('euclid')) as unknown as { current(): number[] }).current()[0]).toBe(6);
    expect((engine.get(id('seq3')) as unknown as { current(): number }).current()).toBe(6);
  });

  it('give CLOCK the song’s beat, and what it clocks with it', () => {
    const { run, rises, transport } = playing(build([['clock', 'clock', { run: 1, bpm: 200 }], ['seq3', 'seq3', { run: 1 }]], 'clock.x4>seq3.clk'));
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
