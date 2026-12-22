// The notes the song offers a module such as QUANT: which, and from exactly when.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFakeAudio, type FakeContext } from './fakeAudio';
import type { Engine as EngineType } from '../../src/audio/Engine';
import { SongNotes } from '../../src/audio/songNotes';
import { Transport } from '../../src/audio/transport';
import type { Harmony } from '../../src/core/chordFollow';
import { parseChord } from '../../src/core/chords';
import { makeModule } from '../../src/core/patch';
import { engineId, setTempo, songEnginePatch, songFromPatch, type Song } from '../../src/core/song';
import { songNotesAt } from '../../src/core/songNotes';
import type { QuantAudio } from '../../src/modules/quant';

const chords = (text: string) => text.split(' ').map((c, i) => ({ ...parseChord(c)!, beat: i * 4 }));
const AM = [0, 4, 9], F = [0, 5, 9], C_MAJOR = [0, 2, 4, 5, 7, 9, 11], OWN = [1];
const patch = (params = {}) => ({ modules: [makeModule('quant', 'q', params)], cables: [] });
/** At 60 bpm a beat is a second, and the song starts 0.05 s after Play. */
const song = (more: Partial<Song>, params = {}): Song => ({ ...setTempo(songFromPatch(patch(params)), 60), ...more });

describe('songNotesAt', () => {
  const h: Harmony = { chords: chords('Am N.C. D/C'), key: { root: 0, scale: 'major' } };
  it('gives the chord there, with its lowest note, and the key where there is none', () => {
    expect([0, 4, 8].map(b => songNotesAt(h, b, 'chords'))).toEqual([AM, C_MAJOR, [0, 2, 6, 9]]);
    expect(songNotesAt(h, 0, 'key')).toEqual(C_MAJOR);
    expect(songNotesAt({ chords: h.chords }, 0, 'key')).toBeUndefined();
    expect(songNotesAt({}, 0, 'chords')).toBeUndefined();
  });
});

describe('SongNotes', () => {
  let now: number, transport: Transport, notes: SongNotes;
  const load = (s: Song) => transport.setSong(s, songEnginePatch(s));
  /** Goes on to time t as the module clock does, and gives the plan then. */
  const until = (t: number) => {
    for (;;) {
      transport.advance(now);
      const plan = notes.plan(now, 'chords', OWN);
      if (now >= t - 1e-9) return plan;
      now += 0.025;
    }
  };
  beforeEach(() => { now = 0; transport = new Transport({ now: () => now, receiver: () => undefined }); notes = new SongNotes(() => transport); });

  it('tells of the next chord ahead of time, for the moment its beat plays', () => {
    load(song({ chords: chords('Am F') }));
    transport.play();
    expect(until(3.5)).toEqual({ notes: AM });
    const { notes: before, next } = until(4);
    expect(before).toEqual(AM);
    expect(next!.notes).toEqual(F);
    expect(next!.t).toBeCloseTo(4.05);
    expect(until(4.1)).toEqual({ notes: F });
  });

  it('swings with the song', () => {
    load(song({ chords: [{ ...parseChord('Am')!, beat: 0 }, { ...parseChord('F')!, beat: 0.5 }], swing: { unit: 0.5, share: 2 / 3 } }));
    transport.play();
    expect(until(0.6).next!.t).toBeCloseTo(0.05 + 2 / 3);
    expect(until(0.8)).toEqual({ notes: F });
  });

  it('goes back with a loop, and follows the playhead while stopped', () => {
    load(song({ chords: chords('Am F'), loop: { start: 3, end: 5, on: true } as Song['loop'] }));
    transport.seek(3);
    transport.play();
    const { next } = until(2);
    expect(next).toMatchObject({ notes: AM });
    expect(next!.t).toBeCloseTo(2.05);
    transport.stop();
    transport.seek(4.5);
    expect(notes.plan(now, 'chords', OWN)).toEqual({ notes: F });
  });

  it('hears chords changed while the song plays, and uses the module’s own notes without any', () => {
    load(song({ chords: chords('Am F') }));
    transport.play();
    until(4);
    load(song({ chords: chords('F') }));
    expect(until(4)).toEqual({ notes: F });
    load(song({}));
    expect(until(4)).toEqual({ notes: OWN });
  });
});

describe('QUANT', () => {
  let Engine: typeof EngineType;
  beforeAll(async () => { installFakeAudio(); ({ Engine } = await import('../../src/audio/Engine')); });

  it('lets through its own notes, or those of the song’s chord, changing as the song plays', () => {
    const engine = new Engine(), own = Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['n' + i, i === 1 ? 1 : 0]));
    const s = song({ chords: chords('Am F') }, own), ctx = engine.ctx as unknown as FakeContext;
    const quant = () => engine.get<QuantAudio>(engineId(s.tracks[0].id, 'q'))!, allowed = () => quant().allowed();
    engine.syncSong(s);
    expect(allowed()).toEqual(OWN);
    expect(quant().bySong()).toBe(false);
    engine.syncSong({ ...s, tracks: s.tracks.map(t => ({ ...t, instrument: patch({ ...own, song: 1 }) })) });
    expect(allowed()).toEqual(AM);
    expect(quant().bySong()).toBe(true);
    engine.transport.play();
    const run = (t: number) => { for (; ctx.currentTime < t; ctx.currentTime += 0.025) engine.tick(); };
    run(4);
    expect(allowed()).toEqual(AM);
    run(4.2);
    expect(allowed()).toEqual(F);
    engine.syncSong(s);
    expect(allowed()).toEqual(OWN);
    const { chords: _, ...bare } = s;
    engine.syncSong({ ...bare, tracks: s.tracks.map(t => ({ ...t, instrument: patch({ ...own, song: 1 }) })) });
    engine.tick();
    expect(allowed()).toEqual(OWN);
    expect(quant().bySong(), 'without chords or a key its keys count').toBe(false);
  });
});
