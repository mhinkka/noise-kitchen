// SCENES with lines: which knobs a line on Morph, A or B moves, and where.
import { describe, expect, it } from 'vitest';
import { withLine } from '../../src/core/automation';
import { between, morphScenes, setKnob, storeScene } from '../../src/core/scenes';
import { playedScenes, sceneValue } from '../../src/core/sceneLines';
import { engineId, songFromPatch } from '../../src/core/song';
import { makeSub } from '../../src/core/subpatch';
import type { Patch } from '../../src/core/types';
import { build } from '../../src/presetKit';

/** A voice with a SCENES module that stores a dark sound in scene 1 and a bright one in scene 2. */
function scened(): Patch {
  let p = build([['vco', 'vco'], ['vcf', 'vcf', { cutoff: 200, res: 0.1 }], ['vca', 'vca'], ['out', 'audio'], ['sc', 'scenes']], 'vco.saw>vcf.in vcf.lpf>vca.in vca.out>out.l');
  p = storeScene(p, 'sc', 1);
  p = storeScene(setKnob(setKnob(p, 'vcf', 'cutoff', 5000), 'vcf', 'res', 0.6), 'sc', 2);
  return setKnob(p, 'vcf', 'cutoff', 200);
}

describe('playedScenes', () => {
  it('lists nothing without a line on Morph, A or B', () => {
    expect(playedScenes(songFromPatch(scened()))).toEqual([]);
  });

  it('moves the stored knobs as turning Morph would, by the engine ids of their modules', () => {
    const s = songFromPatch(withLine(scened(), 'sc', 'morph', [[0, 0], [4, 1]])), id = s.tracks[0].id;
    const [sc] = playedScenes(s);
    expect(sc.module).toBe(engineId(id, 'sc'));
    expect(sc.own).toEqual({ a: 1, b: 2, morph: 0 });
    const cutoff = sc.targets.find(x => x.module === engineId(id, 'vcf') && x.pd.id === 'cutoff')!;
    const turned = morphScenes(setKnob(scened(), 'sc', 'morph', 0.25), 'sc');
    expect(sceneValue(cutoff, 1, 2, 0.25, between)).toBeCloseTo(turned.modules.find(m => m.id === 'vcf')!.params.cutoff, 6);
    expect(sceneValue(cutoff, 2, 2, 0, between)).toBe(5000);
    // An empty scene leaves the knob where the other one has it, and two empty ones where it is
    expect(sceneValue(cutoff, 1, 5, 0.5, between)).toBe(200);
    expect(sceneValue(cutoff, 6, 5, 0.5, between)).toBeUndefined();
  });

  it('leaves out knobs with a line of their own, which goes before the morph', () => {
    const s = songFromPatch(withLine(withLine(scened(), 'sc', 'a', [[0, 2]]), 'vcf', 'res', [[0, 0.3]])), id = s.tracks[0].id;
    const targets = playedScenes(s)[0].targets.filter(x => x.module === engineId(id, 'vcf')).map(x => x.pd.id);
    expect(targets).toContain('cutoff');
    expect(targets).not.toContain('res');
  });

  it('finds a SCENES module inside a sub-patch, with the knobs beside it', () => {
    const inner = withLine(scened(), 'sc', 'morph', [[0, 1]]);
    const s = songFromPatch(makeSub(inner, ['vcf', 'sc'], 'Morpher', 'grp'));
    const [sc] = playedScenes(s), id = s.tracks[0].id;
    expect(sc.module).toBe(engineId(id, 'grp/sc'));
    expect(sc.targets.some(x => x.module === engineId(id, 'grp/vcf') && x.pd.id === 'cutoff')).toBe(true);
  });

  it('skips tracks that are off', () => {
    const s = songFromPatch(withLine(scened(), 'sc', 'morph', [[0, 1]]));
    expect(playedScenes({ ...s, tracks: s.tracks.map(t => ({ ...t, off: true })) })).toEqual([]);
  });
});
