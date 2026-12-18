// SubPath: the way into nested sub-patches that the rack view, MIDI learn and undo use.
import { describe, expect, it } from 'vitest';
import { makeSub } from '../../src/core/subpatch';
import { levels, mapLevels, SubPath } from '../../src/core/subPath';
import type { Patch } from '../../src/core/types';
import { ids, voicePatch } from '../fixtures';

/** The voice patch as VOICE (vco + AMP) in the rack, with AMP (vcf, env, vca) inside VOICE. */
function nested(): Patch {
  return makeSub(makeSub(voicePatch(), ['vcf', 'env', 'vca'], 'AMP', 'amp'), ['vco', 'amp'], 'VOICE', 'voice');
}
const AMP = SubPath.of(['voice', 'amp']);

describe('SubPath basics', () => {
  it('describes the rack as the empty path', () => {
    expect(SubPath.of([])).toBe(SubPath.ROOT);
    expect(SubPath.ROOT.isRoot).toBe(true);
    expect(SubPath.ROOT.depth).toBe(0);
    expect(SubPath.ROOT.last).toBeUndefined();
    expect(SubPath.ROOT.prefix).toBe('');
  });

  it('walks in and out', () => {
    const p = SubPath.ROOT.child('voice').child('amp');
    expect(p.equals(AMP)).toBe(true);
    expect(p.depth).toBe(2);
    expect(p.last).toBe('amp');
    expect(p.parent().equals(SubPath.of(['voice']))).toBe(true);
    expect(p.take(0)).toBe(SubPath.ROOT);
    expect(p.take(5)).toBe(p);
    expect(p.equals(SubPath.of(['voice']))).toBe(false);
  });

  it('gives the id prefix flatten uses for modules at this level', () => {
    expect(AMP.prefix).toBe('voice/amp/');
  });
});

describe('SubPath on a patch', () => {
  it('finds the patch inside the innermost sub-patch', () => {
    expect(ids(AMP.in(nested())!)).toEqual(['vcf', 'env', 'vca']);
    expect(SubPath.ROOT.in(nested())).toEqual(nested());
  });

  it('leads nowhere once a sub-patch on the way is gone, and validIn keeps what still leads somewhere', () => {
    const gone = SubPath.of(['voice', 'nope']);
    expect(gone.in(nested())).toBeNull();
    expect(gone.validIn(nested()).equals(SubPath.of(['voice']))).toBe(true);
    expect(AMP.validIn(nested())).toBe(AMP);
    expect(SubPath.of(['vco']).validIn(nested())).toBe(SubPath.ROOT); // a module, but not a sub-patch
  });

  it('names the sub-patches along the path', () => {
    expect(AMP.names(nested())).toEqual(['VOICE', 'AMP']);
  });

  it('changes the patch deep inside and leaves every other level as it was', () => {
    const root = nested();
    const next = AMP.update(root, p => ({ ...p, modules: p.modules.map(m => (m.id === 'vcf' ? { ...m, params: { ...m.params, res: 0.9 } } : m)) }));
    expect(AMP.in(next)!.modules.find(m => m.id === 'vcf')!.params.res).toBe(0.9);
    expect(next.cables).toBe(root.cables);
    expect(JSON.stringify(root)).toBe(JSON.stringify(nested())); // the old patch is untouched
  });

  it('returns the root itself when fn changes nothing or the path leads nowhere', () => {
    const root = nested();
    expect(AMP.update(root, p => p)).toBe(root);
    expect(SubPath.of(['nope']).update(root, () => ({ modules: [], cables: [] }))).toBe(root);
  });

  it('prunes jacks on the way out when an inner module is deleted', () => {
    const root = nested();
    const next = AMP.update(root, p => ({ modules: p.modules.filter(m => m.id !== 'env'), cables: p.cables.filter(c => c.from.m !== 'env' && c.to.m !== 'env') }));
    const amp = SubPath.of(['voice']).in(next)!.modules.find(m => m.id === 'amp')!;
    expect(amp.sub!.ins.map(x => x.label)).toEqual(['In']); // Gate fed the deleted ADSR
    // VOICE's own Gate jack fed only AMP's Gate, so it goes too, with the KEYS cable into it
    const voice = next.modules.find(m => m.id === 'voice')!;
    expect(voice.sub!.ins.map(x => x.label)).toEqual(['V/Oct']);
    expect(next.cables.some(c => c.from.m === 'keys' && c.from.p === 'gate')).toBe(false);
  });

  it('marks which inner jacks are the sub-patch\'s own, with their labels', () => {
    const b = AMP.boundary(nested());
    expect(b.get('env')).toEqual({ 'gate:i': 'Gate' });
    expect(b.get('vcf')).toEqual({ 'in:i': 'In' });
    expect(b.get('vca')).toEqual({ 'out:o': 'Out' });
    expect(SubPath.ROOT.boundary(nested()).size).toBe(0);
  });
});

describe('levels and mapLevels', () => {
  it('lists every level, the rack first, each with its path', () => {
    expect(levels(nested()).map(l => [l.path.prefix, ids(l.patch)])).toEqual([
      ['', ['keys', 'voice', 'out']],
      ['voice/', ['vco', 'amp']],
      ['voice/amp/', ['vcf', 'env', 'vca']],
    ]);
  });

  it('applies a change at every level, innermost first', () => {
    const order: string[] = [];
    const tagged = mapLevels(nested(), (p, path) => {
      order.push(path.prefix);
      return { ...p, modules: p.modules.map(m => ({ ...m, params: { ...m.params, seen: 1 } })) };
    });
    expect(order).toEqual(['voice/amp/', 'voice/', '']);
    expect(levels(tagged).every(l => l.patch.modules.every(m => m.params.seen === 1))).toBe(true);
  });
});
