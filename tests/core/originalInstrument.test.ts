// A track's instrument beside its original: which modules are the same, and putting it back.
import { describe, expect, it } from 'vitest';
import { lineOf, withLine } from '../../src/core/automation';
import { counterparts, counterpartsAt, originalInSong, reloaded } from '../../src/core/originalInstrument';
import { freshIds } from '../../src/core/patch';
import { renameTrack, updateInstrument } from '../../src/core/song';
import { freshSong } from '../../src/core/songShare';
import { makeSub } from '../../src/core/subpatch';
import { SubPath } from '../../src/core/subPath';
import type { Patch } from '../../src/core/types';
import { PRESETS } from '../../src/presets';
import { EXAMPLE_SONGS } from '../../src/songs';
import { voicePatch, wires } from '../fixtures';

const turned = (p: Patch, id: string, param: string, v: number): Patch => ({ ...p, modules: p.modules.map(m => (m.id === id ? { ...m, params: { ...m.params, [param]: v } } : m)) });

describe('the modules of an instrument and of its original', () => {
  it('are paired by id, and without that by type in order', () => {
    const was = voicePatch(), now = freshIds(was), pairs = counterparts(now, was);
    expect(now.modules.map(m => pairs.get(m.id)?.id)).toEqual(was.modules.map(m => m.id));
    const without = { ...was, modules: was.modules.filter(m => m.id !== 'vcf') };
    expect(counterparts(was, without).has('vcf')).toBe(false);
    expect(counterparts(was, without).size).toBe(was.modules.length - 1);
  });

  it('are all there for every built-in instrument as it is loaded', () => {
    for (const p of PRESETS) expect(counterparts(freshIds(p.patch), p.patch).size, p.name).toBe(p.patch.modules.length);
  });

  it('are found inside a sub-patch too, and nowhere if the original has none', () => {
    const was = makeSub(voicePatch(), ['vcf', 'vca'], 'Filter', 'sub1'), sub = was.modules.find(m => m.sub)!, now = freshIds(was);
    const path = SubPath.of([now.modules.find(m => m.sub)!.id]);
    expect(counterpartsAt(now, was, path).size).toBe(sub.sub!.patch.modules.length);
    expect(counterpartsAt(now, voicePatch(), path).size).toBe(0);
  });
});

describe('an instrument put back to its original', () => {
  it('has the knobs, modules and cables of the original, and the lines it follows now', () => {
    const was = withLine(voicePatch(), 'vcf', 'res', [[0, 0.2]]);
    const now = freshIds(withLine(turned({ ...voicePatch(), cables: [] }, 'vcf', 'cutoff', 95), 'vco', 'fine', [[0, 0.5]]));
    const back = reloaded(now, was), of = (id: string) => back.modules.find(m => m.id === id)!;
    expect(of('vcf').params.cutoff).toBe(800);
    expect(wires(back)).toEqual(wires(was));
    expect(lineOf(of('vco'), 'fine')).toEqual([[0, 0.5]]);
    expect(lineOf(of('vcf'), 'res')).toBeUndefined();
  });
});

describe('the original in the saved song', () => {
  const canon = EXAMPLE_SONGS[0].make();

  it('is the instrument of the same track, wherever that is now', () => {
    const open = freshSong(canon), i = 2, id = open.tracks[i].id;
    const changed = updateInstrument({ ...open, tracks: [...open.tracks].reverse() }, id, p => turned(p, p.modules[0].id, 'oct', 1));
    expect(originalInSong(changed.tracks.find(t => t.id === id)!, canon)).toBe(canon.tracks[i].instrument);
    expect(originalInSong(renameTrack(changed, id, 'Fiddle').tracks.find(t => t.id === id)!, canon)?.name).toBe(canon.tracks[i].instrument.name);
  });

  it('is not there for an instrument loaded since', () => {
    expect(originalInSong({ ...canon.tracks[0], instrument: freshIds(canon.tracks[0].instrument) }, canon)).toBeUndefined();
    expect(originalInSong({ ...canon.tracks[0], instrument: { ...canon.tracks[0].instrument, name: 'Other' } }, canon)).toBeUndefined();
  });
});
