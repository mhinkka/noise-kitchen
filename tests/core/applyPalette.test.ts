// Giving all there is in a song the colours chosen in Settings, and the colours of modules worked out from those of their families.
import { afterEach, describe, expect, it } from 'vitest';
import { colorsFor, withPalette } from '../../src/core/applyPalette';
import { chosenGroupColor, groupColor, groupOf, moduleColor, setFamilyColors, tidyFamilyColors } from '../../src/core/moduleGroups';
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
    expect(withPalette(cables, 'cables', [RED, GREEN])).toBe(cables);
    expect(withPalette(s, 'tracks', [RED, GREEN]).tracks.map(t => t.color)).toEqual([RED, RED]);
  });
  it('are taken by all sections and scenes by their names', () => {
    const s = { ...songFromPatch(voicePatch()), sections: [{ name: 'Verse', length: 8, color: OLD }, { name: 'Chorus', length: 8 }] };
    expect(withPalette(s, 'sections', [RED]).sections).toEqual([{ name: 'Verse', length: 8 }, { name: 'Chorus', length: 8 }]);
    const done = withPalette(s, 'sections', [RED]);
    expect(withPalette(done, 'sections', [RED])).toBe(done);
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
