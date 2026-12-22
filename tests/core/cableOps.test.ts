// Cable colours: stepping through the palette and recolouring one cable.
import { describe, expect, it } from 'vitest';
import { CABLE_COLOR_NAMES, cableColorName, MAX_PALETTE, newPaletteColor, nextCableColor, recolorCable, textOn, tidyPalette } from '../../src/core/cableOps';
import { SECTION_COLORS } from '../../src/core/cableColors';
import { CABLE_COLORS } from '../../src/core/patch';
import type { Patch } from '../../src/core/types';

const p: Patch = {
  modules: [],
  cables: [
    { id: 'a', from: { m: 'x', p: 'o' }, to: { m: 'y', p: 'i' }, color: CABLE_COLORS[0] },
    { id: 'b', from: { m: 'x', p: 'o' }, to: { m: 'z', p: 'i' }, color: CABLE_COLORS[1] },
  ],
};

describe('cable colours', () => {
  it('step through every colour and wrap round', () => {
    let c = CABLE_COLORS[0];
    const seen = [c];
    for (let i = 1; i < CABLE_COLORS.length; i++) seen.push((c = nextCableColor(c)));
    expect(seen).toEqual(CABLE_COLORS);
    expect(nextCableColor(c)).toBe(CABLE_COLORS[0]);
  });

  it('start from the first colour for one not in the palette', () => {
    expect(nextCableColor('#123456')).toBe(CABLE_COLORS[0]);
  });

  it('recolour only the cable asked for, leaving the patch untouched', () => {
    const q = recolorCable(p, 'b', CABLE_COLORS[4]);
    expect(q.cables[1].color).toBe(CABLE_COLORS[4]);
    expect(q.cables[0]).toBe(p.cables[0]);
    expect(p.cables[1].color).toBe(CABLE_COLORS[1]);
  });

  it('have a name for every colour', () => {
    expect(CABLE_COLOR_NAMES).toHaveLength(CABLE_COLORS.length);
  });

  it('step through a palette of your own', () => {
    const pal = ['#111111', '#222222', '#333333'];
    expect(nextCableColor('#222222', pal)).toBe('#333333');
    expect(nextCableColor('#333333', pal)).toBe('#111111');
    expect(nextCableColor(CABLE_COLORS[0], pal)).toBe('#111111'); // a colour not in it starts from the first
  });

  it('name the default colours, and give others as their code', () => {
    expect(cableColorName(CABLE_COLORS[3])).toBe('Blue');
    expect(cableColorName('#a0b1c2')).toBe('#A0B1C2');
  });
});

describe('palettes read back from storage', () => {
  it('keep #rrggbb colours once each, in lower case', () => {
    expect(tidyPalette(['#AABBCC', '#aabbcc', 'red', 5, '#123', '#001122'])).toEqual(['#aabbcc', '#001122']);
  });

  it('are refused with fewer than two colours, and cut to the most allowed', () => {
    expect(tidyPalette(['#aabbcc'])).toBeNull();
    expect(tidyPalette('nope')).toBeNull();
    const many = Array.from({ length: 20 }, (_, i) => '#0000' + i.toString(16).padStart(2, '0'));
    expect(tidyPalette(many)).toHaveLength(MAX_PALETTE);
  });
});

describe('adding a colour to a palette', () => {
  it('brings back a missing default colour first', () => {
    expect(newPaletteColor(CABLE_COLORS.slice(0, 3))).toBe(CABLE_COLORS[3]);
  });

  it('makes a new colour, not one already there, once every default is in', () => {
    let pal = [...CABLE_COLORS];
    while (pal.length < MAX_PALETTE) {
      const c = newPaletteColor(pal);
      expect(c).toMatch(/^#[0-9a-f]{6}$/);
      expect(pal).not.toContain(c);
      pal = [...pal, c];
    }
  });
});

describe('the colours of sections', () => {
  it('have names, and white text can be read on all of them', () => {
    for (const c of SECTION_COLORS) expect([cableColorName(c).startsWith('#'), textOn(c)]).toEqual([false, '#ffffff']);
  });
  it('take dark text once they are light', () => expect([textOn('#ffe680'), textOn('#000000')]).toEqual(['#111214', '#ffffff']));
  it('are what a palette of them lacks first', () => expect(newPaletteColor(SECTION_COLORS.slice(1), SECTION_COLORS)).toBe(SECTION_COLORS[0]));
});
