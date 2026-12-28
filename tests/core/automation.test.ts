// The lines that automated knobs follow: their values, and that they stay in their song and nowhere else.
import { beforeAll, describe, expect, it } from 'vitest';
import { voicePatch } from '../fixtures';
import { canAutomate, hasLines, lineAt, lineOf, linesOf, withLine, withoutLines, type Line } from '../../src/core/automation';
import { makeClip, pasteClip } from '../../src/core/clipboard';
import { param, toggle } from '../../src/core/params';
import { freshIds, recheckTypes, sanitize } from '../../src/core/patch';
import { readShareHash, readSongHash, shareUrl, songUrl } from '../../src/core/shareLink';
import { duplicateTrack, sanitizeSong, songEnginePatch, songFromPatch } from '../../src/core/song';
import { writeLibraryFile } from '../../src/core/subLibraryFile';
import { defOf, editSub, makeSub, ungroup } from '../../src/core/subpatch';
import type { ModuleState, Patch } from '../../src/core/types';
import { copyTrack, sanitizeCopied } from '../../src/core/trackCopy';
import { getSpec, moduleOrder } from '../../src/modules';
import { fromFile, instrumentStore, toFile } from '../../src/ui/library';

const SWEEP: Line = [[0, 200], [8, 3200]];
const swept = () => withLine(voicePatch(), 'vcf', 'cutoff', SWEEP);
const json = <T>(x: T): unknown => JSON.parse(JSON.stringify(x));
const vcf = (p: Patch) => p.modules.find(m => m.type === 'vcf')!;

/** The swept voice with its filter in a sub-patch in a sub-patch, whose outer panel shows Cutoff as "out". */
function nested(line = SWEEP): Patch {
  const show = (p: Patch, id: string, m: string, k: string, as: string) => editSub(p, id, { ...p.modules.find(x => x.id === id)!.sub!, name: 'X', knobs: [{ id: as, label: 'Cut', m, p: k }] });
  const one = show(makeSub(voicePatch(), ['vcf'], 'IN', 'in'), 'in', 'vcf', 'cutoff', 'mid');
  return withLine(show(makeSub(one, ['in'], 'OUT', 'out'), 'out', 'in', 'mid', 'big'), 'out', 'big', line);
}

describe('lineAt', () => {
  const plain = param('x', 'X', 0, 10, 0), cutoff = param('c', 'C', 20, 20000, 20, { exp: true });

  it('goes straight from point to point, and holds the first and last values outside them', () => {
    const line: Line = [[2, 0], [4, 10], [8, 5]];
    expect([0, 2, 3, 4, 6, 8, 99].map(b => lineAt(line, plain, b))).toEqual([0, 0, 5, 10, 7.5, 5, 5]);
  });
  it('sweeps an exponential knob evenly in its travel', () => {
    expect(lineAt([[0, 100], [2, 10000]], cutoff, 1)).toBeCloseTo(1000, 0);
  });
  it('jumps where two points share a beat, also when they come first or last', () => {
    const line: Line = [[0, 1], [0, 2], [4, 2], [4, 8], [6, 8], [6, 3]];
    expect([0, 2, 3.999, 4, 5, 6, 7].map(b => +lineAt(line, plain, b).toFixed(2))).toEqual([2, 2, 2, 8, 8, 3, 3]);
  });
  it('keeps switches and knobs with steps where they are until the next point', () => {
    expect([0, 3.9, 4].map(b => lineAt([[0, 0], [4, 1]], toggle('t', 'T'), b))).toEqual([0, 0, 1]);
    expect([3.9, 4].map(b => lineAt([[0, 0], [4, 7]], param('s', 'S', 0, 10, 0, { step: 1 }), b))).toEqual([0, 7]);
  });
});

describe('which knobs can follow a line', () => {
  it('leaves out Run, the tempo of sequencers and everything that changes how many voices a module has', () => {
    for (const type of moduleOrder()) {
      const { params, polyWidth } = getSpec(type).def, own = Object.fromEntries(params.map(p => [p.id, p.def]));
      for (const pd of params) {
        if (pd.id === 'run' || pd.id === 'bpm') expect(canAutomate(pd), `${type} ${pd.id}`).toBe(false);
        if (!polyWidth || !canAutomate(pd)) continue;
        for (const v of [pd.min, pd.max]) expect(polyWidth({ ...own, [pd.id]: v }, 'pv'), `${type} ${pd.id}`).toBe(polyWidth(own, 'pv'));
      }
    }
    expect(canAutomate(getSpec('audio').def.params[0])).toBe(true);
  });
  it('does not give a line to a knob that cannot have one or is not there', () => {
    expect(hasLines(withLine(withLine(voicePatch(), 'keys', 'poly', [[0, 1]]), 'vcf', 'nothing', [[0, 1]]))).toBe(false);
  });
});

describe('changing lines', () => {
  it('puts points in order and in range, and takes the line away with the last of them', () => {
    const p = withLine(voicePatch(), 'vcf', 'res', [[4, 99], [-1, 0.5]]);
    expect(lineOf(vcf(p), 'res')).toEqual([[0, 0.5], [4, defOf(vcf(p)).params.find(x => x.id === 'res')!.max]]);
    expect(vcf(withLine(p, 'vcf', 'res', []))).toEqual(vcf(voicePatch()));
  });
  it('keeps the line of a knob on a sub-patch with the module whose knob it is, however deep', () => {
    const p = nested(), out = p.modules.find(m => m.id === 'out' && m.sub)!;
    expect(out.auto).toBeUndefined();
    expect(lineOf(out, 'big')).toEqual(SWEEP);
    expect(linesOf(songEnginePatch(songFromPatch(p))).map(l => [l.module.split('|')[1], l.pd.id, l.points])).toEqual([['out/in/vcf', 'cutoff', SWEEP]]);
    expect(lineOf(withLine(p, 'out', 'big', []).modules.find(m => m.sub)!, 'big')).toBeUndefined();
  });
});

describe('lines in their song', () => {
  const song = () => songFromPatch(swept());
  const lines = (p: Patch) => linesOf(songEnginePatch(songFromPatch(p))).map(l => [l.pd.id, l.points]);
  const ONE = [['cutoff', SWEEP]];

  it('stay through saving, links, new ids, copied tracks and grouping', async () => {
    const s = song(), kept = sanitizeSong(json(s))!;
    expect(lines(kept.tracks[0].instrument)).toEqual(ONE);
    expect(lines((await readSongHash(new URL(await songUrl(s, 'http://x/')).hash))!.tracks[0].instrument)).toEqual(ONE);
    expect(lines(freshIds(swept()))).toEqual(ONE);
    const two = duplicateTrack(s, s.tracks[0].id);
    expect(linesOf(songEnginePatch(two)).map(l => l.module.split('|')[0])).toEqual(two.tracks.map(t => t.id));
    const copied = sanitizeCopied(json(copyTrack(s, s.tracks[0].id)));
    expect(copied?.kind === 'track' && lines(copied.track.instrument)).toEqual(ONE);
    const grouped = makeSub(swept(), ['vcf', 'vca'], 'G', 'g');
    expect(lines(grouped)).toEqual(ONE);
    expect(lines(ungroup(grouped, 'g', t => t + '9').patch)).toEqual(ONE);
    expect(lines(sanitizeSong(json(songFromPatch(nested())))!.tracks[0].instrument)).toEqual(ONE);
  });
  it('are kept shorter in a link, but as good as they were', async () => {
    const s = songFromPatch(withLine(voicePatch(), 'env', 'a', [[1 / 3, 0.00123456], [2, 0.5]]));
    const back = (await readSongHash(new URL(await songUrl(s, 'http://x/')).hash))!;
    expect(lines(back.tracks[0].instrument)).toEqual([['a', [[0.3333, 0.0012346], [2, 0.5]]]]);
  });
  it('of unknown shape are repaired, and those of knobs that are gone dropped', () => {
    const raw = json(songFromPatch(voicePatch())) as { tracks: { instrument: Patch }[] };
    Object.assign(vcf(raw.tracks[0].instrument), { auto: { cutoff: [[4, 1e9], 'x', [1, 'y'], [0, 300], [null, 3]], gone: [[0, 1]], res: 'no', drive: [] } });
    Object.assign(raw.tracks[0].instrument.modules.find(m => m.type === 'keys')!, { auto: { poly: [[0, 1]] } });
    const p = sanitizeSong(raw)!.tracks[0].instrument;
    expect(p.modules.filter(m => m.auto).map(m => m.auto)).toEqual([{ cutoff: [[0, 300], [4, defOf(vcf(p)).params.find(x => x.id === 'cutoff')!.max]] }]);
  });
  it('come back with a module whose type was not known for a while', () => {
    const raw = json(songFromPatch(voicePatch())) as { tracks: { instrument: Patch }[] };
    const m = vcf(raw.tracks[0].instrument) as unknown as Record<string, unknown>;
    Object.assign(m, { type: 'lib:x/y', auto: { cutoff: SWEEP } });
    const p = sanitizeSong(raw)!.tracks[0].instrument, missing = p.modules.find(x => x.type === 'missing')!;
    expect(missing.missing!.module.auto).toEqual({ cutoff: SWEEP });
    expect(JSON.stringify(withoutLines(p))).not.toContain('auto');
    expect(JSON.stringify(sanitize(json(p)))).not.toContain('auto');
    expect(recheckTypes(p)).toBe(p);
  });
});

describe('lines of an instrument that leaves its song', () => {
  beforeAll(() => {
    const store = new Map<string, string>();
    (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
  });

  it('are left out of the library, files, links, the clipboard and sub-patch libraries', async () => {
    for (const p of [swept(), nested()]) {
      expect(hasLines(p)).toBe(true);
      expect(hasLines(sanitize(json(p))!)).toBe(false);
      expect(instrumentStore.save('Mine', p)).toBe(true);
      expect(localStorage.getItem('modsynth.library.v1')).not.toContain('auto');
      const file = await toFile('Mine', p);
      expect(file).not.toContain('"auto"');
      expect(fromFile(file)!.patch.modules.length).toBe(p.modules.length);
      const shared = await readShareHash(new URL(await shareUrl(p, 'Mine', 'http://x/')).hash);
      expect(hasLines(shared!.patch)).toBe(false);
      expect(hasLines(pasteClip(voicePatch(), makeClip(p, p.modules.map(m => m.id)), null, false).patch)).toBe(false);
    }
    const sub = nested().modules.find(m => m.sub) as ModuleState;
    expect(writeLibraryFile({ name: 'L', description: '', subs: [{ name: 'X', module: sub }] })).not.toContain('"auto"');
  });
  it('leaves an instrument without lines as it was', () => {
    expect(withoutLines(voicePatch())).toEqual(voicePatch());
  });
});
