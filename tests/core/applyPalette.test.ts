// Giving all there is in a song the colours chosen in Settings, and the colours of modules worked out from those of their families.
import { afterEach, describe, expect, it } from 'vitest';
import { colorsFor, familyColorsOf, withPalette, withTheme } from '../../src/core/applyPalette';
import { PLAIN_PALETTES } from '../../src/core/themePalettes';
import { THEMES, themeOf } from '../../src/core/themes';
import { chosenGroupColor, COLORED_GROUPS, groupColor, groupOf, moduleColor, setFamilyColors, tidyFamilyColors } from '../../src/core/moduleGroups';
import { addTrack, songFromPatch } from '../../src/core/song';
import { defOf, makeSub } from '../../src/core/subpatch';
import { getDef } from '../../src/modules';
import { voicePatch } from '../fixtures';

const RED = '#ff0000', BLUE = '#0000ff', GREEN = '#00ff00', OLD = '#123456';

describe('the colours of a palette', () => {
  it('keep what has them, and give the others those not in use first', () => {
    expect([...colorsFor([OLD, BLUE, OLD, '#111111', '#222222'], [RED, BLUE, GREEN])]).toEqual([[OLD, RED], [BLUE, BLUE], ['#111111', GREEN], ['#222222', RED]]);
  });
  it('go to all cables, those in sub-patches too, and to all tracks', () => {
    const p = voicePatch(), inner = makeSub(p, ['vco', 'vcf'], 'sub', 'Tone'), s = addTrack(songFromPatch(inner, [OLD]), voicePatch(), [OLD]);
    const all = (q: typeof p): string[] => [...q.cables.map(c => c.color), ...q.modules.flatMap(m => (m.sub ? all(m.sub.patch) : []))];
    const cables = withPalette(s, 'cables', [RED, GREEN]);
    expect(cables.tracks.flatMap(t => all(t.instrument)).every(c => c === RED || c === GREEN)).toBe(true);
  });
  it('can be told apart again after all had one', () => {
    const s = addTrack(addTrack(songFromPatch(voicePatch(), [OLD]), voicePatch(), [BLUE]), voicePatch(), [GREEN]), colors = (x: typeof s) => x.tracks.map(t => t.color);
    const wires = (x: typeof s) => x.tracks.map(t => new Set(t.instrument.cables.map(c => c.color)).size);
    for (const what of ['tracks', 'cables'] as const) {
      const one = withPalette(s, what, [RED]);
      expect(withPalette(one, what, [RED])).toBe(one);
      const back = withPalette(one, what, [RED, BLUE, GREEN]);
      if (what === 'tracks') expect([colors(one), colors(back)]).toEqual([[RED, RED, RED], [RED, BLUE, GREEN]]);
      else expect([wires(one), wires(back)]).toEqual([[1, 1, 1], [3, 3, 3]]);
      expect(withPalette(back, what, [RED, BLUE, GREEN])).toBe(back);
    }
  });
  it('are dealt out in turn where all have colours of the palette already', () => {
    const s = songFromPatch(voicePatch()), t = s.tracks[0], of = (...cs: string[]) => ({ ...s, tracks: cs.map((color, i) => ({ ...t, id: `t${i}`, color })) });
    expect(withPalette(of(RED, RED, BLUE), 'tracks', [RED, BLUE, GREEN], true).tracks.map(x => x.color)).toEqual([RED, BLUE, GREEN]);
    const kept = of(RED, RED, BLUE), one = of(BLUE);
    expect(withPalette(kept, 'tracks', [RED, BLUE, GREEN])).toBe(kept);
    expect(withPalette(one, 'tracks', [RED, BLUE], true)).toBe(one);
  });
  it('are taken by all sections and scenes by their names', () => {
    const s = { ...songFromPatch(voicePatch()), sections: [{ name: 'Verse', length: 8, color: OLD }, { name: 'Chorus', length: 8 }] };
    expect(withPalette(s, 'sections', [RED]).sections).toEqual([{ name: 'Verse', length: 8 }, { name: 'Chorus', length: 8 }]);
    const done = withPalette(s, 'sections', [RED]);
    expect(withPalette(done, 'sections', [RED])).toBe(done);
  });
});

describe('the colours of a theme for everything', () => {
  it('give each family of modules one of its own, near what it was, and plain themes none', () => {
    for (const t of THEMES) {
      const found = familyColorsOf(t.palettes), given = Object.values(found);
      if (t.palettes === PLAIN_PALETTES) { expect(found).toEqual({}); continue; }
      expect(Object.keys(found).sort()).toEqual(COLORED_GROUPS.map(g => g.id).sort());
      expect(new Set(given).size).toBe(given.length);
      expect(tidyFamilyColors(found)).toEqual(found);
    }
    const { source, filter } = familyColorsOf(themeOf('summer').palettes);
    expect([source, filter]).toEqual(['#d9442b', '#2f80b4']);
  });
  it('go to cables, tracks and sections, and leave alone what has them', () => {
    const s = { ...addTrack(songFromPatch(voicePatch(), [OLD]), voicePatch(), [BLUE]), sections: [{ name: 'Verse', length: 8, color: OLD }] }, { palettes } = themeOf('winter');
    const done = withTheme(s, palettes);
    expect(done.tracks.map(t => t.color)).toEqual(palettes.cables.slice(0, 2));
    expect(done.tracks[0].instrument.cables.every(c => palettes.cables.includes(c.color))).toBe(true);
    expect(done.sections?.[0].color).toBeUndefined();
    expect(withTheme(done, palettes)).toBe(done);
  });
});

describe('the colours of modules', () => {
  afterEach(() => setFamilyColors({}));
  it('are offsets from that of their family, which can be another', () => {
    const before = [moduleColor('vco'), getDef('vco').color, getDef('kick').color];
    expect(before[0]).toBe(before[1]);
    setFamilyColors({ source: '#2060c0' });
    expect(groupColor(groupOf('vco'))).toBe('#2060c0');
    const own = ['vco', 'macro', 'wave', 'noise'].map(t => getDef(t as 'vco').color);
    expect(new Set(own).size).toBe(4);
    expect(own).not.toContain(before[0]);
    expect(getDef('kick').color).toBe(before[2]);
    // A module with a name of its own has the colour of its type
    expect(defOf({ id: 'a', type: 'vco', params: {}, name: 'Mine' }).color).toBe(own[0]);
    setFamilyColors({});
    expect([moduleColor('vco'), defOf({ id: 'a', type: 'vco', params: {}, name: 'Mine' }).color]).toEqual([before[0], before[0]]);
  });
  it('can be one for all, without forgetting those of the families', () => {
    setFamilyColors({ source: '#2060c0' }, '#445566');
    expect(['vco', 'noise', 'kick', 'sub'].map(t => getDef(t as 'vco').color)).toEqual(Array(4).fill('#445566'));
    expect([groupColor(groupOf('vco')), chosenGroupColor(groupOf('vco'))]).toEqual(['#445566', '#2060c0']);
  });
  it('are read back defensively', () => {
    expect(tidyFamilyColors({ source: '#ABCDEF', drums: 'red', nothing: '#000000', mod: 3 })).toEqual({ source: '#abcdef' });
    expect(tidyFamilyColors(null)).toEqual({});
  });
});
