// Which drums of a kit have a row in the drum editor, and what keeps and carries that choice.
import { describe, expect, it } from 'vitest';
import { countHits, sameLayout, tidyDrumLayout, withDrumShown, withKitStarted, withLayoutOf, withShownDrums, withStartLayout } from '../../src/core/drumLayout';
import { frozenNeed, frozenPart } from '../../src/core/freeze';
import { makeModule, sanitize } from '../../src/core/patch';
import { withPads } from '../../src/core/padMap';
import { RollRows } from '../../src/core/rollRows';
import { readShareHash, readSongHash, shareUrl, songUrl } from '../../src/core/shareLink';
import { makeClip, putClip, songFromPatch, swapInstrument, updateInstrument } from '../../src/core/song';
import type { Patch } from '../../src/core/types';
import { voicePatch } from '../fixtures';

const KICK = 36, SNARE = 38, HAT = 42, BELL = 56;
const kit = (): Patch => ({ modules: [makeModule('kit', 'kit'), makeModule('audio', 'out')], cables: [], name: 'Kit' });
const chosen = (...drums: number[]) => withShownDrums(kit(), drums);

describe('the drums shown', () => {
  it('are kept in order, each once, and go back to the usual ones without a trace', () => {
    const p = chosen(BELL, KICK, KICK);
    expect(p.drums).toEqual({ shown: [KICK, BELL] });
    expect(withDrumShown(p, [KICK, BELL], SNARE, true).drums?.shown).toEqual([KICK, SNARE, BELL]);
    expect(withDrumShown(p, [KICK, BELL], BELL, false).drums?.shown).toEqual([KICK]);
    expect(withShownDrums(p)).toEqual(kit());
  });
  it('start from the usual rows when the first one is hidden', () => {
    const usual = RollRows.drums([]).pitches;
    expect(withDrumShown(kit(), usual, KICK, false).drums?.shown).toEqual([...usual].reverse().filter(d => d !== KICK));
  });
  it('are never none at all, and the same ones again change nothing', () => {
    const p = chosen(KICK, HAT);
    expect(withShownDrums(p, [])).toBe(p);
    expect(withShownDrums(p, [HAT, KICK])).toBe(p);
    expect(withDrumShown(chosen(KICK), [KICK], KICK, false)).toEqual(chosen(KICK));
  });
  it('are read back defensively', () => {
    expect(tidyDrumLayout({ shown: [42, 'x', 36, 36, 1.5, -1, 200, null] })).toEqual({ shown: [36, 42] });
    for (const bad of [undefined, null, 3, {}, { shown: 'all' }, { shown: [] }, { shown: ['x'] }]) expect(tidyDrumLayout(bad)).toBeUndefined();
    expect('drums' in sanitize({ ...kit(), drums: { shown: [] } })!).toBe(false);
  });
  it('keep the pads beside them, each part apart from the other', () => {
    expect(tidyDrumLayout({ pads: { 0: 36, 1: null, 2: 'x', '-1': 36, 1.5: 36, 999: 36, 3: 400 } })).toEqual({ pads: { 0: 36, 1: null } });
    expect(tidyDrumLayout({ pads: [36, 38] })).toBeUndefined();
    const p = withPads(chosen(KICK), { 0: BELL });
    expect(withShownDrums(p).drums).toEqual({ pads: { 0: BELL } });
    expect(withPads(p).drums).toEqual({ shown: [KICK] });
    expect(sanitize(JSON.parse(JSON.stringify(p)))!.drums).toEqual({ shown: [KICK], pads: { 0: BELL } });
  });
  it('go along in storage and in links, of an instrument and of a song', async () => {
    const p = withPads(chosen(KICK, HAT), { 3: BELL, 4: null }), hash = (url: string) => url.slice(url.indexOf('#'));
    expect(sanitize(JSON.parse(JSON.stringify(p)))!.drums).toEqual(p.drums);
    expect((await readShareHash(hash(await shareUrl(p, 'Kit', 'http://x/'))))!.patch.drums).toEqual(p.drums);
    expect((await readSongHash(hash(await songUrl(songFromPatch(p), 'http://x/'))))!.tracks[0].instrument.drums).toEqual(p.drums);
  });
  it('are taken over by another drum kit without its own, and by nothing else', () => {
    const p = chosen(KICK), inner: Patch = { modules: [{ ...makeModule('mult', 'sub'), type: 'sub', sub: { name: 'S', patch: kit(), ins: [], outs: [], knobs: [] } }], cables: [] };
    expect(withLayoutOf(p, kit()).drums).toEqual(p.drums);
    expect(withLayoutOf(p, inner).drums).toEqual(p.drums);
    expect(withLayoutOf(p, chosen(HAT)).drums).toEqual({ shown: [HAT] });
    expect(withLayoutOf(p, voicePatch()).drums).toBeUndefined();
    const s = songFromPatch(p);
    expect(swapInstrument(s, s.tracks[0].id, kit()).tracks[0].instrument.drums).toEqual(p.drums);
  });
  it('are at first those of new kits, unless the kit or the one before it has its own', () => {
    const start = { shown: [BELL] };
    expect(withStartLayout(kit(), start).drums).toEqual(start);
    expect(withStartLayout(chosen(HAT), start).drums).toEqual({ shown: [HAT] });
    expect(withStartLayout(voicePatch(), start).drums).toBeUndefined();
    expect(withLayoutOf(chosen(KICK), kit(), start).drums).toEqual({ shown: [KICK] });
    expect(withLayoutOf(voicePatch(), kit(), start).drums).toEqual(start);
    // A KIT added to a rack makes it a kit; anything added to a kit leaves it as it is
    expect(withKitStarted({ modules: [], cables: [] }, kit(), start).drums).toEqual(start);
    expect(withKitStarted(kit(), kit(), start).drums).toBeUndefined();
    expect([sameLayout({ shown: [KICK, HAT] }, { shown: [HAT, KICK] }), sameLayout({ shown: [KICK] }, undefined)]).toEqual([true, false]);
  });
  it('do not make a frozen track render again', () => {
    const s = songFromPatch(kit()), id = s.tracks[0].id, full = putClip(s, id, makeClip(0, 4, [{ pitch: KICK, start: 0, length: 0.25, vel: 1 }]));
    const key = (x: typeof s) => frozenNeed(frozenPart(x, x.tracks[0])!, 'v1').key;
    expect(key(updateInstrument(full, id, p => withShownDrums(p, [HAT])))).toBe(key(full));
  });
});

describe('rows for chosen drums only', () => {
  it('say which drums have none, and move hits only between those there are', () => {
    const rows = RollRows.of([KICK, BELL, SNARE]);
    expect(rows.pitches).toEqual([BELL, SNARE, KICK]);
    expect([KICK, HAT].map(d => rows.has(d))).toEqual([true, false]);
    expect(RollRows.every.has(HAT)).toBe(true);
    expect(rows.moveUp([{ pitch: SNARE }], 1)).toEqual([{ pitch: BELL }]);
    expect(rows.moveUp([{ pitch: KICK }, { pitch: SNARE }], 5)).toEqual([{ pitch: SNARE }, { pitch: BELL }]);
  });
  it('are told of by how many hits each drum has', () => {
    expect([...countHits([{ pitch: HAT }, { pitch: KICK }, { pitch: HAT }])]).toEqual([[KICK, 1], [HAT, 2]]);
  });
});
