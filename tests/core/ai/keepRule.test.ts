import { describe, expect, it } from 'vitest';
import { modifiedLine, IMPROVE_LEVELS, KeepRule, levelOf, playsChords, type ImproveLevel } from '../../../src/core/ai/keepRule';
import { editInstrument, editSong, type EditWorld } from '../../../src/core/ai/operations';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { MAX_DESC } from '../../../src/core/instrumentInfo';
import { songOfParts, type MidiPart } from '../../../src/core/midiImport';
import { barCount, makeClip, sanitizeSong, type Note, type Song } from '../../../src/core/song';
import { playsDrums, playsSeveral } from '../../../src/core/songPlayback';
import type { TrackerModule } from '../../../src/core/tracker/module';
import { readTracker } from '../../../src/core/tracker/readTracker';
import { songOfTracker, trackerSong, type TrackerSong } from '../../../src/core/tracker/trackerSong';
import { PRESETS } from '../../../src/presets';
import { EXAMPLE_SONGS } from '../../../src/songs';
import { savedHere } from '../../../src/ui/ai/browserKept';
import { modBytes, WAVE } from '../../trackerBytes';

const named = (n: string) => savedHere.instrument(n)!;
const world: EditWorld = { instrument: name => savedHere.instrument(name), moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#222222'] };
const line: Note[] = [60, 62, 64, 65].map((pitch, i) => ({ pitch, start: i * 4, length: 4, vel: 0.8 }));
const chords: Note[] = line.flatMap(n => [n, { ...n, pitch: n.pitch + 4 }]);
const part = (name: string, gm: MidiPart['gm'], notes: Note[]): MidiPart => ({ name, gm, notes, vol: 1, pan: 0 });

const poly = PRESETS.find(p => p.gm === 49)!.name, other = PRESETS.find(p => p.gm === 51)!.name, kit = PRESETS.find(p => p.gm === 'drums')!.name;
const mono = PRESETS.find(p => p.gm && p.gm !== 'drums' && !playsSeveral(p.patch))?.name;

/** A song of three parts, as the MIDI dialog makes one. */
const imported = (): Song => songOfParts({ bpm: 120, beatsPerBar: 4, parts: [], remarks: [], about: 'Copyright someone' }, 'Tune', [
  { part: part('Strings', 49, chords), instrument: named(poly) },
  { part: part('Lead', 81, line), instrument: named(poly) },
  { part: part('Drums', 'drums', line.map(n => ({ ...n, pitch: 36 }))), instrument: named(kit) },
]);

/** Edits a song under the rule, as the editor does. */
function edited(song: Song, ops: unknown[], level: ImproveLevel = 'sounds', handPicked: string[] = [], wish = '') {
  return new KeepRule(song, level, handPicked, wish).rule(editSong(song, ops, world).song);
}
const refused = (fn: () => unknown, why: RegExp) => { expect(fn).toThrow(ToolInputError); expect(fn).toThrow(why); };

describe('what an improvement keeps', () => {
  it('allows new sounds, a mix, effect tracks, sections and a key at every level', () => {
    for (const { id } of IMPROVE_LEVELS) {
      const s = imported();
      const out = edited(s, [
        { op: 'setInstrument', track: 'Strings', instrument: other }, { op: 'mix', track: 'Lead', volume: 60, pan: -20 },
        { op: 'addTrack', instrument: 'Shared hall', name: 'Hall' }, { op: 'send', track: 'Strings', to: 'Hall', amount: 40 },
        { op: 'renameTrack', track: 'Lead', name: 'Melody' }, { op: 'setKey', key: 'C major' }, { op: 'setSections', sections: [{ name: 'Intro', bar: 1 }, { name: 'Verse', bar: 3 }] },
      ], id);
      expect(out.tracks).toHaveLength(4);
      expect(out.sections).toHaveLength(2);
    }
  });

  it('allows groups of the parts, but none that silences them', () => {
    const group = { op: 'groupTracks', tracks: ['Strings', 'Lead'], name: 'Tune' };
    for (const level of ['sounds', 'parts'] as const) {
      expect(edited(imported(), [group, { op: 'mix', track: 'Tune', volume: 70 }], level).tracks).toHaveLength(4);
      refused(() => edited(imported(), [group, { op: 'mix', track: 'Tune', mute: true }], level), /in the group “Tune”/);
      refused(() => edited(imported(), [group, { op: 'setLine', track: 'Tune', knob: 'volume', points: [{ bar: 1, value: 0 }] }], level), /silences more than a quarter/);
      refused(() => edited(imported(), [{ op: 'humanize', track: 'Lead', timing: 40 }], level), /must stay exactly/);
    }
  });

  it('allows lines and fades, but none that silences a part', () => {
    const line = (knob: object, points: [number, number][]) => [{ op: 'setLine', ...knob, points: points.map(([bar, value]) => ({ bar, value })) }];
    const lead = { track: 'Lead', knob: 'volume' }, master = { knob: 'volume' };
    for (const level of ['sounds', 'parts'] as const) {
      expect(edited(imported(), line(lead, [[1, 0], [2, 80]]), level).tracks[1].auto?.vol).toHaveLength(2);
      expect(edited(imported(), line(master, [[4, 100], [5, 0]]), level).auto?.vol).toHaveLength(2);
      refused(() => edited(imported(), line(lead, [[1, 0]]), level), /silences more than a quarter/);
      refused(() => edited(imported(), line(master, [[1, 100], [2, 0]]), level), /silences more than a quarter/);
    }
    expect(edited(imported(), line(lead, [[1, 0]]), 'free').tracks[1].auto?.vol).toHaveLength(1);
  });

  it('refuses a solo on a track it added, which would silence the parts, but not on an effect track', () => {
    const soloed = (instrument: string) => [{ op: 'addTrack', instrument, name: 'New' }, { op: 'mix', track: 'New', solo: true }];
    refused(() => edited(imported(), soloed(other), 'parts'), /soloed, which silences/);
    expect(edited(imported(), soloed('Shared hall'), 'parts').tracks).toHaveLength(4);
    expect(edited(imported(), soloed(other), 'free').tracks).toHaveLength(4);
  });

  it('lets what was soloed, muted or turned down before stay so in the song at hand', () => {
    const s = imported(), was: Song = { ...editSong(s, [{ op: 'groupTracks', tracks: ['Strings', 'Lead'], name: 'Tune' }, { op: 'mix', track: 'Tune', mute: true }, { op: 'mix', track: 'Drums', solo: true }], world).song, vol: 0.01 };
    expect(() => edited(was, [{ op: 'mix', track: 'Lead', pan: 20 }])).not.toThrow();
  });

  it('keeps recordings as they are cut and turned, and the clips to launch', () => {
    const s = imported(), clip = { ...makeClip(0, 4, []), kind: 'audio' as const, audio: { sample: 'smp-hum', at: 0, secs: 2 } };
    const was = sanitizeSong({ ...s, scenes: [{ id: 'a' }], tracks: s.tracks.map((t, i) => (i === 1 ? { ...t, clips: [clip], slots: { a: makeClip(0, 4, line.slice(0, 1)) } } : t)) })!;
    const id = was.tracks[1].clips[0].id, rule = (after: Song) => new KeepRule(was, 'parts', [], '').whatWasLost(after);
    expect(rule(was)).toBeUndefined();
    refused(() => edited(was, [{ op: 'transposeRecording', clip: id, semitones: 2 }]), /recordings must stay/);
    expect(rule({ ...was, tracks: was.tracks.map(t => ({ ...t, slots: undefined })) })).toMatch(/must stay/);
    expect(rule({ ...was, scenes: [{ id: 'a' }, { id: 'b' }] })).toMatch(/scenes/);
  });

  it('takes no example song for changed when nothing was done to it', () => {
    for (const e of EXAMPLE_SONGS) {
      const s = e.make();
      expect(new KeepRule(s, 'sounds', s.tracks.map(t => t.id), '').whatWasLost(sanitizeSong(s)!), e.name).toBeUndefined();
    }
  });

  it('refuses changed notes, clips, tempo, length and parts at the first two levels, and lets them be at the last', () => {
    const s = imported(), clip = s.tracks[1].clips[0].id;
    const changes: [unknown, RegExp][] = [
      [{ op: 'setNotes', clip, notes: [{ pitch: 'C4', beat: 0, length: 1 }] }, /recordings must stay/],
      [{ op: 'moveClip', clip, bar: 2 }, /recordings must stay/],
      [{ op: 'removeTrack', track: 'Lead' }, /must stay/],
      [{ op: 'tempo', bpm: 100 }, /tempo/],
      [{ op: 'mix', track: 'Lead', mute: true }, /be heard/],
      [{ op: 'mix', track: 'Lead', volume: 0 }, /be heard/],
      [{ op: 'insertBars', bar: 1, bars: 1 }, /must stay/],
    ];
    for (const [op, why] of changes) {
      refused(() => edited(s, [op]), why);
      refused(() => edited(s, [op], 'parts'), why);
      expect(() => edited(s, [op], 'free')).not.toThrow();
    }
  });

  it('allows new parts only from the second level on, and there within the length of the song', () => {
    const s = imported(), add = (bar: number) => [{ op: 'addTrack', instrument: poly, name: 'Pad' }, { op: 'addClip', track: 'Pad', bar, notes: [{ pitch: 'C3', beat: 0, length: 4 }] }];
    refused(() => edited(s, add(1)), /new track/);
    expect(edited(s, add(1), 'parts').tracks).toHaveLength(4);
    refused(() => edited(s, add(barCount(s) + 1), 'parts'), /bars long/);
    expect(edited(s, add(barCount(s) + 1), 'free').tracks).toHaveLength(4);
  });

  it('refuses instruments on which a part would not sound, at every level', () => {
    const s = imported();
    expect(playsDrums(named(kit))).toBe(true);
    for (const { id } of IMPROVE_LEVELS) {
      refused(() => edited(s, [{ op: 'setInstrument', track: 'Drums', instrument: poly }], id), /plays drums/);
      refused(() => edited(s, [{ op: 'setInstrument', track: 'Lead', instrument: kit }], id), /pitches/);
      refused(() => edited(s, [{ op: 'setInstrument', track: 'Lead', instrument: 'empty' }], id), /nothing in its instrument|no instrument/i);
      if (mono) {
        refused(() => edited(s, [{ op: 'setInstrument', track: 'Strings', instrument: mono }], id), /one note at a time/);
        expect(() => edited(s, [{ op: 'setInstrument', track: 'Lead', instrument: mono }], id)).not.toThrow();
      }
    }
  });

  it('keeps an instrument chosen by hand, whose knobs may be turned', () => {
    const s = imported(), t = s.tracks[1], rule = new KeepRule(s, 'free', [t.id], '');
    refused(() => edited(s, [{ op: 'setInstrument', track: 'Lead', instrument: other }], 'free', [t.id]), /wants its instrument kept/);
    expect(() => edited(s, [{ op: 'setInstrument', track: 'Strings', instrument: other }], 'free', [t.id])).not.toThrow();
    const m = t.instrument.modules.find(x => 'cutoff' in x.params) ?? t.instrument.modules[0];
    expect(() => rule.rule(editInstrument(s, t.id, [], [{ op: 'bypass', module: m.id }], world).song)).not.toThrow();
  });

  it('keeps the samples of a tracker file, to which modules may be added', () => {
    const t = trackerSong(readTracker(modBytes({ samples: [WAVE], patterns: [{ 0: { 0: [60, 1] } }] }), 'x.mod') as TrackerModule, 0.5) as TrackerSong;
    const s = songOfTracker(t, 'Tune', t.parts, new Map([[0, 'smp-1']])), { id } = s.tracks[0], rule = new KeepRule(s, 'sounds', [id], '');
    expect(rule.whatWasLost(sanitizeSong(s)!)).toBeUndefined();
    refused(() => rule.rule(editSong(s, [{ op: 'setInstrument', track: id, instrument: other }], world).song), /own samples/);
    expect(() => rule.rule(editSong(s, [{ op: 'mix', track: id, volume: 50 }], world).song)).not.toThrow();
    expect(() => rule.rule(editInstrument(s, id, [], [{ op: 'bypass', module: 'multi' }], world).song)).not.toThrow();
  });

  it('notes once in the description that it was modified, and lets nobody else change it or the name', () => {
    const s = imported(), rule = new KeepRule(s, 'free', [], 'Jarre *composition*').rule;
    const once = rule(editSong(s, [{ op: 'mix', track: 'Lead', volume: 50 }], world).song);
    expect(once.desc).toBe('Copyright someone\n\n*Modified with the assistant, after “Jarre \\*composition\\*”.*');
    expect(rule(editSong(once, [{ op: 'mix', track: 'Lead', volume: 60 }], world).song).desc).toBe(once.desc);
    refused(() => rule(editSong(once, [{ op: 'songInfo', description: 'By Jarre' }], world).song), /description/);
    refused(() => rule(editSong(once, [{ op: 'songInfo', name: 'Oxygene' }], world).song), /name/);
    expect(modifiedLine('')).toBe('*Modified with the assistant.*');
    const full = { ...s, desc: 'x'.repeat(MAX_DESC) };
    expect(edited(full, [{ op: 'mix', track: 'Lead', volume: 50 }]).desc).toBe(full.desc);
  });

  it('tells chords from a line whose notes overlap', () => {
    expect(playsChords(chords)).toBe(true);
    expect(playsChords(line.map(n => ({ ...n, length: 5 })))).toBe(false);
    expect(playsChords([])).toBe(false);
  });

  it('reads back a level, or the most careful one', () => {
    expect(levelOf('free')).toBe('free');
    expect(levelOf('all')).toBe('sounds');
  });
});
