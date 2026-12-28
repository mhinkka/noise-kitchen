// What modules get from their track and the song without a cable.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setSend } from '../../src/core/sends';
import { addTrack, followTrack, songFromPatch, type Song } from '../../src/core/song';
import { songFeeds } from '../../src/core/songFeeds';
import { makeSub } from '../../src/core/subpatch';
import { SubPath } from '../../src/core/subPath';
import type { Patch } from '../../src/core/types';
import { getSpec, moduleOrder } from '../../src/modules';
import { build } from '../../src/presetKit';
import { voicePatch } from '../fixtures';

/** The kinds of what each module of a patch gets, by module. */
const kinds = (p: Patch, here = SubPath.ROOT, s: Song = songFromPatch(p)) => Object.fromEntries([...songFeeds(s, s.tracks[0], here)].map(([id, f]) => [id, f.map(x => x.kind).join()]));

describe('what modules get from the song', () => {
  it('gives the notes to the keyboards, or to a TRACK IN with a note jack patched', () => {
    expect(kinds(voicePatch())).toEqual({ keys: 'notes' });
    const both = build([['keys', 'keys'], ['in', 'trackin'], ['vco', 'vco']], 'in.voct>vco.voct');
    expect(kinds(both)).toEqual({ in: 'notes,tempo' });
    expect(kinds({ ...both, cables: [] })).toEqual({ keys: 'notes', in: 'tempo' });
  });

  it('gives the tempo to what has no clock patched in, and marks the jack it stands for', () => {
    const p = build([['clk', 'clock'], ['a', 'seq3'], ['b', 'euclid']], 'clk.x4>a.clk');
    expect(kinds(p)).toEqual({ clk: 'tempo', a: 'notes', b: 'tempo' });
    const s = songFromPatch(p);
    expect(songFeeds(s, s.tracks[0], SubPath.ROOT).get('b')![0].jacks).toEqual(['clk']);
    const free = build([['clk', 'clock'], ['in', 'trackin']], 'in.clk>clk.reset'), t = songFromPatch(free);
    expect(kinds(free, SubPath.ROOT, followTrack(t, t.tracks[0].id, false))).toEqual({ in: 'tempo' });
  });

  it('gives QUANT the chords only while Song is on, and a bypassed module nothing', () => {
    const quant = (song: number, bypass?: boolean): Patch => { const p: Patch = { ...build([['q', 'quant', { song }], ['o', 'audio']], 'q.out>o.l'), cables: [] }; return { ...p, modules: p.modules.map(m => ({ ...m, bypass })) }; };
    expect([kinds(quant(0)), kinds(quant(1)), kinds(quant(2)), kinds(quant(1, true))]).toEqual([{}, { q: 'harmony' }, { q: 'harmony' }, {}]);
  });

  it('names the tracks that send to an effect track', () => {
    let s = addTrack(songFromPatch({ ...voicePatch(), name: 'Lead' }), build([['ret', 'return'], ['out', 'audio']], 'ret.l>out.l'));
    const text = () => [...songFeeds(s, s.tracks[1], SubPath.ROOT).values()][0][0].text;
    expect(text()).toContain('None does yet');
    s = setSend(s, s.tracks[0].id, s.tracks[1].id, 0.5);
    expect(text()).toContain('“Lead”');
  });

  it('shows on a sub-patch what the modules inside it get, and inside it on those', () => {
    const p = makeSub(voicePatch(), ['keys', 'vco'], 'Voice', 's1');
    expect(kinds(p)).toEqual({ s1: 'notes' });
    expect(kinds(p, SubPath.of(['s1']))).toEqual({ keys: 'notes' });
  });

  it('knows every module that keeps to the song, and by inputs they have', () => {
    for (const { def } of moduleOrder().map(getSpec)) {
      const file = def.type === 'trackin' ? 'trackIn' : def.type;
      let code = ''; try { code = readFileSync(`src/modules/${file}.ts`, 'utf8'); } catch { /* a type made elsewhere */ }
      expect(!!def.inTime, def.type).toBe(code.includes('new SongFollower('));
      if (def.inTime?.unless) expect(def.inputs.map(x => x.id), def.type).toContain(def.inTime.unless);
    }
  });
});
