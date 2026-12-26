// The assistant's operation that draws lines on knobs, and what it is told of lines.
import { describe, expect, it } from 'vitest';
import { editInstrument, editSong, type EditWorld } from '../../../src/core/ai/operations';
import { describeSong, describeTrack } from '../../../src/core/ai/songReader';
import { knobsToMove, songDigest } from '../../../src/core/ai/songDigest';
import { ToolInputError } from '../../../src/core/ai/toolInput';
import { MASTER, MIX } from '../../../src/core/mixLines';
import { sanitizeSong, songFromPatch, type Song } from '../../../src/core/song';
import { lineAtPlace, linesOfTrack } from '../../../src/core/trackLines';
import { voicePatch } from '../../fixtures';

const world: EditWorld = { instrument: () => undefined, moduleType: () => undefined, sample: () => undefined, trackPalette: ['#111111'], cablePalette: ['#abcdef'] };
const base = songFromPatch({ ...voicePatch(), name: 'Bass' }), id = base.tracks[0].id;
const edit = (s: Song, ...ops: object[]) => editSong(s, ops, world);
const draw = (o: object, s = base) => edit(s, { op: 'setLine', ...o });
const fails = (fn: () => unknown, message: RegExp) => { expect(fn).toThrow(ToolInputError); expect(fn).toThrow(message); };

describe('setLine', () => {
  it('draws a line on a knob by label, in bars, leaving the knob’s own value', () => {
    const { song, changes } = draw({ track: 'Bass', module: 'vcf', knob: 'Cutoff', points: [{ bar: 5, value: 4000 }, { bar: 1.5, value: 200 }] });
    expect(lineAtPlace(song, id, { module: 'vcf', param: 'cutoff' })).toEqual([[2, 200], [16, 4000]]);
    expect(song.tracks[0].instrument.modules.find(m => m.id === 'vcf')!.params.cutoff).toBe(800);
    expect(changes).toEqual([{ text: 'Drew the line of Cutoff of VCF in “Bass”', track: id, module: 'vcf' }]);
    expect(linesOfTrack(sanitizeSong(song)!.tracks[0])).toHaveLength(1);
  });

  it('draws volume and pan in percent, and the master volume without a track', () => {
    const points = [{ bar: 1, value: 0 }, { bar: 3, value: 80 }];
    const s = edit(base, { op: 'setLine', track: id, knob: 'volume', points }, { op: 'setLine', track: id, knob: 'pan', points: [{ bar: 1, value: -50 }] }, { op: 'setLine', knob: 'volume', points }).song;
    expect(lineAtPlace(s, id, { module: MIX, param: 'vol' })).toEqual([[0, 0], [8, 0.8]]);
    expect(lineAtPlace(s, id, { module: MIX, param: 'pan' })).toEqual([[0, -0.5]]);
    expect(lineAtPlace(s, '', { module: MASTER, param: 'vol' })).toEqual([[0, 0], [8, 0.8]]);
    expect(describeSong(s).masterVolumeLine).toBe('Master volume: 0% at bar 1, 80% at bar 3');
  });

  it('reaches a knob inside a sub-patch', () => {
    const sub = editInstrument(base, id, [], [{ op: 'makeSubPatch', modules: ['vcf', 'vca'], name: 'Tone', id: 'tone' }], world).song;
    const { song, changes } = draw({ track: id, module: 'tone/vcf', knob: 'cutoff', points: [{ bar: 1, value: 500 }] }, sub);
    expect(linesOfTrack(song.tracks[0]).map(l => [l.module, l.param])).toEqual([['tone/vcf', 'cutoff']]);
    expect(changes[0]).toMatchObject({ module: 'vcf', path: ['tone'] });
    expect(knobsToMove(sub)).toContain('tone/vcf (VCF)');
    fails(() => draw({ track: id, module: 'nope/vcf', knob: 'cutoff', points: [] }, sub), /leads to no sub-patch/);
  });

  it('takes a line away, but not one that is not there', () => {
    const on = { track: id, knob: 'volume' }, s = draw({ ...on, points: [{ bar: 1, value: 50 }] }).song;
    const r = draw({ ...on, points: [] }, s);
    expect(linesOfTrack(r.song.tracks[0])).toEqual([]);
    expect(r.changes[0].text).toBe('Removed the line of the volume of “Bass”');
    fails(() => draw({ ...on, points: [] }), /no line to remove/);
  });

  it('says what is wrong', () => {
    const points = [{ bar: 1, value: 1 }];
    fails(() => draw({ knob: 'pan', points }), /master volume/);
    fails(() => draw({ track: id, knob: 'cutoff', points }), /module’s id/);
    fails(() => draw({ track: id, module: 'vcf', knob: 'warmth', points }), /no knob “warmth”/);
    fails(() => draw({ track: id, module: 'vcf', knob: 'cutoff', points: [{ bar: 1, value: 1e6 }] }), /takes a number from/);
    fails(() => draw({ track: id, knob: 'volume', points: [{ bar: 0, value: 50 }] }), /point 1/);
    fails(() => draw({ track: id, knob: 'volume', points: [{ bar: 1, value: 50, beat: 2 }] }), /takes no “beat”/);
    fails(() => draw({ track: id, knob: 'volume', points: Array(501).fill({ bar: 1, value: 1 }) }), /at most 500/);
  });
});

it('the readers tell lines: their points for one track, their names in the song and its digest', () => {
  const s = draw({ track: id, module: 'vcf', knob: 'cutoff', points: [{ bar: 1, value: 200 }, { bar: 9, value: 4000 }] }).song;
  const [line] = describeTrack(s.tracks[0], s, true).linesFollowed as string[];
  expect(line).toMatch(/^VCF Cutoff: .*200.* at bar 1, .*4000.* at bar 9$/);
  expect(describeTrack(s.tracks[0], s).number).toBe(1);
  expect(describeTrack(s.tracks[0], s).linesFollowed).toEqual(['VCF Cutoff']);
  expect(songDigest(s)).toContain('lines followed by VCF Cutoff');
});

it('the knobs offered for movement are those of filters and effects, with values and ranges', () => {
  const text = knobsToMove(base);
  expect(text).toMatch(/vcf \(VCF\): .*Cutoff 800 \(\d+ to \d+\)/);
  expect(text).not.toContain('vca (');
  expect(text).not.toContain('vco (');
});
