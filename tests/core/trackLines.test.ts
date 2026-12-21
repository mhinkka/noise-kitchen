// The lines of a track as the tracks view lists them, and writing one back.
import { describe, expect, it } from 'vitest';
import { voicePatch } from '../fixtures';
import { linesOf, withLine } from '../../src/core/automation';
import { songEnginePatch, songFromPatch } from '../../src/core/song';
import { editSub, makeSub } from '../../src/core/subpatch';
import { knobKey, knobPlace, putLine, trackLines } from '../../src/core/trackLines';
import type { Patch } from '../../src/core/types';

const inSub = (): Patch => {
  const p = makeSub(withLine(voicePatch(), 'vcf', 'cutoff', [[0, 300]]), ['vcf'], 'FILTER', 'box');
  return editSub(p, 'box', { ...p.modules.find(m => m.id === 'box')!.sub!, name: 'FILTER', knobs: [{ id: 'k', label: 'Tone', m: 'vcf', p: 'cutoff' }] });
};

describe('trackLines', () => {
  it('lists the lines of an instrument by the names on its panels', () => {
    const p = withLine(withLine(voicePatch(), 'vca', 'level', [[0, 1]]), 'vcf', 'cutoff', [[0, 300]]);
    expect(trackLines(p).map(l => l.name).sort()).toEqual(['VCA Level', 'VCF Cutoff']);
    expect(trackLines(voicePatch())).toEqual([]);
  });
  it('numbers knobs of the same name', () => {
    const p = withLine(voicePatch(), 'vcf', 'cutoff', [[0, 300]]), vcf = p.modules.find(m => m.id === 'vcf')!;
    expect(trackLines({ ...p, modules: [...p.modules, { ...vcf, id: 'vcf2' }] }).map(l => l.name)).toEqual(['VCF Cutoff', 'VCF Cutoff 2']);
  });
  it('finds those inside sub-patches, where their knobs on the panel lead and the engine plays them', () => {
    const p = inSub(), [line] = trackLines(p), s = songFromPatch(p);
    expect(line).toMatchObject({ module: 'box/vcf', param: 'cutoff', name: 'FILTER › VCF Cutoff' });
    expect(knobKey(knobPlace(p.modules.find(m => m.id === 'box')!, 'k'))).toBe(knobKey(line));
    expect(linesOf(songEnginePatch(s)).map(l => l.module)).toEqual([`${s.tracks[0].id}|box/vcf`]);
  });
  it('writes a line back, also inside a sub-patch, and takes it away', () => {
    const s = songFromPatch(inSub()), id = s.tracks[0].id, at = { module: 'box/vcf', param: 'cutoff' };
    const next = putLine(s, id, at, [[0, 200], [4, 900]]);
    expect(trackLines(next.tracks[0].instrument)[0].points).toEqual([[0, 200], [4, 900]]);
    expect(trackLines(putLine(s, id, at, []).tracks[0].instrument)).toEqual([]);
  });
});
