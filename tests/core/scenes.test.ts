// Scenes: storing, recalling and morphing knob snapshots, and keeping them valid through copies,
// fresh ids, sub-patches and loading.
import { describe, expect, it } from 'vitest';
import { pasteClip, makeClip } from '../../src/core/clipboard';
import { freshIds, sanitize } from '../../src/core/patch';
import { sanitizeScenes, SCENE_SLOTS } from '../../src/core/sceneData';
import { between, captureScene, clearScene, morphScenes, recallScene, setKnob, slotsOf, storeScene } from '../../src/core/scenes';
import { flatten, makeSub, ungroup } from '../../src/core/subpatch';
import { getDef } from '../../src/modules';
import type { Patch } from '../../src/core/types';
import { build, wrap } from '../../src/presetKit';

/** A voice with a sequencer and SCENES: ids seq, vcf, env, out, sc. */
const base = () => build(
  [['seq', 'seq', { run: 1 }], ['vco', 'vco'], ['vcf', 'vcf', { cutoff: 200, res: 0.1 }], ['env', 'adsr'], ['vca', 'vca'], ['out', 'audio', { vol: 0.5 }], ['sc', 'scenes']],
  'seq.voct>vco.voct seq.gate>env.gate vco.saw>vcf.in vcf.lpf>vca.in env.env>vca.cv vca.out>out.l');

const knob = (p: Patch, m: string, k: string) => p.modules.find(x => x.id === m)!.params[k];
const turn = (p: Patch, m: string, k: string, v: number) => setKnob(p, m, k, v);

/** The base patch with scene 1 dark (cutoff 200) and scene 2 bright (cutoff 5000, res 0.8, first step a fifth up). */
function twoScenes(): Patch {
  let p = storeScene(base(), 'sc', 1);
  p = turn(turn(turn(p, 'vcf', 'cutoff', 5000), 'vcf', 'res', 0.8), 'seq', 'p0', 7);
  return storeScene(p, 'sc', 2);
}

describe('captureScene', () => {
  it('stores every knob of every module but SCENES itself, Run switches and protected knobs', () => {
    const s = captureScene(base());
    expect(Object.keys(s).sort()).toEqual(['env', 'seq', 'vca', 'vcf', 'vco']);
    expect(s.vcf).toEqual({ ...base().modules.find(m => m.id === 'vcf')!.params });
    expect(s.seq.run).toBeUndefined(); // a scene never stops the music
    expect(s.out).toBeUndefined(); // AUDIO's only knob, Volume, is protected
  });
});

describe('storing and clearing', () => {
  it('fills slots and trims trailing empty ones', () => {
    const p = twoScenes();
    expect(slotsOf(p.modules.find(m => m.id === 'sc')!).map(s => !!s)).toEqual([true, true, false, false, false, false, false, false]);
    expect(clearScene(p, 'sc', 2).modules.find(m => m.id === 'sc')!.scenes).toHaveLength(1);
    expect(clearScene(clearScene(p, 'sc', 2), 'sc', 1).modules.find(m => m.id === 'sc')!.scenes).toBeUndefined();
  });

  it('ignores modules that are not SCENES', () => {
    const p = base();
    expect(storeScene(p, 'vcf', 1)).toBe(p);
  });
});

describe('recalling', () => {
  it('sets every stored knob back and makes the scene A with Morph at 0', () => {
    const p = recallScene(twoScenes(), 'sc', 1);
    expect(knob(p, 'vcf', 'cutoff')).toBe(200);
    expect(knob(p, 'seq', 'p0')).toBe(base().modules[0].params.p0);
    expect(knob(p, 'sc', 'a')).toBe(1);
    expect(knob(p, 'sc', 'morph')).toBe(0);
  });

  it('leaves knobs the scene does not hold, and does nothing for an empty slot', () => {
    let p = twoScenes();
    p = turn(p, 'out', 'vol', 0.1);
    expect(knob(recallScene(p, 'sc', 1), 'out', 'vol')).toBe(0.1);
    expect(recallScene(p, 'sc', 5)).toBe(p);
  });
});

describe('morphing', () => {
  /** Scene 1 to scene 2 with Morph at t. */
  const at = (t: number) => turn(turn(turn(twoScenes(), 'sc', 'a', 1), 'sc', 'b', 2), 'sc', 'morph', t);

  it('reaches A at 0 and B at 1', () => {
    expect(knob(at(0), 'vcf', 'cutoff')).toBe(200);
    expect(knob(at(1), 'vcf', 'cutoff')).toBe(5000);
    expect(knob(at(1), 'vcf', 'res')).toBe(0.8);
  });

  it('glides exponential knobs evenly in knob travel: halfway is the geometric middle', () => {
    expect(knob(at(0.5), 'vcf', 'cutoff')).toBeCloseTo(Math.sqrt(200 * 5000), -1);
    expect(knob(at(0.5), 'vcf', 'res')).toBeCloseTo(0.45, 5);
  });

  it('switches stepped knobs, such as sequencer notes, at the halfway point', () => {
    expect(knob(at(0.49), 'seq', 'p0')).toBe(base().modules[0].params.p0);
    expect(knob(at(0.5), 'seq', 'p0')).toBe(7);
  });

  it('follows A and B changes too', () => {
    const p = turn(at(1), 'sc', 'b', 1); // both ends scene 1
    expect(knob(p, 'vcf', 'cutoff')).toBe(200);
  });

  it('changes nothing when both scenes are empty, and keeps untouched modules as the same objects', () => {
    const p = turn(base(), 'sc', 'morph', 0.7);
    expect(knob(p, 'vcf', 'cutoff')).toBe(200);
    const q = twoScenes(), r = morphScenes(q, 'sc');
    expect(r.modules.find(m => m.id === 'vco')).toBe(q.modules.find(m => m.id === 'vco'));
  });

  it('uses the one scene that holds a knob when the other does not', () => {
    let p = twoScenes();
    const sc = p.modules.find(m => m.id === 'sc')!;
    const { vcf: _gone, ...noVcf } = sc.scenes![1]!;
    p = { ...p, modules: p.modules.map(m => (m === sc ? { ...sc, scenes: [sc.scenes![0], noVcf] } : m)) };
    expect(knob(turn(p, 'sc', 'morph', 1), 'vcf', 'cutoff')).toBe(200);
  });

  it('does not move the knobs of other modules when an ordinary knob turns', () => {
    const p = twoScenes();
    expect(knob(turn(p, 'vco', 'fine', 0.2), 'vcf', 'cutoff')).toBe(5000);
  });
});

describe('between', () => {
  const lin = getDef('vcf').params.find(p => p.id === 'res')!;
  const toggle = getDef('seq').params.find(p => p.id === 'g0')!;
  it('glides continuous knobs and flips switches halfway', () => {
    expect(between(lin, 0, 1, 0.25)).toBeCloseTo(0.25, 5);
    expect(between(toggle, 0, 1, 0.4)).toBe(0);
    expect(between(toggle, 0, 1, 0.6)).toBe(1);
  });
});

describe('scenes through copies, fresh ids and sub-patches', () => {
  it('follow fresh ids when a preset or file is loaded', () => {
    const p = twoScenes(), f = freshIds(p);
    const vcf = f.modules.find(m => m.type === 'vcf')!.id;
    const sc = f.modules.find(m => m.type === 'scenes')!;
    expect(Object.keys(sc.scenes![1]!)).toContain(vcf);
    expect(knob(recallScene(f, sc.id, 2), vcf, 'cutoff')).toBe(5000);
  });

  it('play the copies when SCENES is copied with them, and the originals otherwise', () => {
    const p = twoScenes();
    const both = pasteClip(p, makeClip(p, ['vcf', 'sc']), null, false);
    const [vcf2, sc2] = both.ids;
    expect(knob(recallScene(both.patch, sc2, 2), vcf2, 'cutoff')).toBe(5000);
    const alone = pasteClip(p, makeClip(p, ['sc']), null, false);
    expect(Object.keys(alone.patch.modules.find(m => m.id === alone.ids[0])!.scenes![0]!)).toContain('vcf');
  });

  it('follow inner modules renamed on ungroup', () => {
    const wrapped = makeSub(twoScenes(), ['vcf', 'sc'], 'S', 's');
    const clash: Patch = { ...wrapped, modules: [...wrapped.modules, { id: 'vcf', type: 'vcf', params: {} }] };
    const { patch, ids } = ungroup(clash, 's', t => t + '-x');
    const sc = patch.modules.find(m => m.id === 'sc')!;
    expect(ids[0]).toBe('vcf-x');
    expect(Object.keys(sc.scenes![1]!)).toContain('vcf-x');
  });

  it('work from a Morph knob shown on a sub-patch, keeping its other shown knobs in step', () => {
    // SCENES and the VCF inside a sub-patch showing Morph (k1) and the VCF cutoff (k2)
    const p = wrap(twoScenes(), ['vcf', 'sc'], 's', 'S', [['sc', 'morph', 'Morph'], ['vcf', 'cutoff', 'Cutoff']]);
    const q = turn(turn(p, 's', 'k1', 0), 's', 'k1', 1);
    // Scene 2 is B by default: the shown Cutoff knob and the sound both move to it
    expect(knob(q, 's', 'k2')).toBe(5000);
    expect(flatten(q).modules.find(m => m.id === 's/vcf')!.params.cutoff).toBe(5000);
  });
});

describe('loading scenes', () => {
  it('round-trips through JSON and the patch checker', () => {
    const p = twoScenes();
    expect(sanitize(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('keeps only numbers, at most eight slots, and drops scenes from other module types', () => {
    expect(sanitizeScenes('nope')).toBeUndefined();
    expect(sanitizeScenes([null, null])).toBeUndefined();
    expect(sanitizeScenes([{ vcf: { cutoff: 300, res: 'x', drive: NaN } }, 5])).toEqual([{ vcf: { cutoff: 300 } }]);
    expect(sanitizeScenes(Array.from({ length: 20 }, () => ({}))!)).toHaveLength(SCENE_SLOTS);
    const p = sanitize({ modules: [{ id: 'f', type: 'vcf', params: {}, scenes: [{}] }], cables: [] })!;
    expect(p.modules[0].scenes).toBeUndefined();
  });
});
