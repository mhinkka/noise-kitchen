// The Instrument menu's list by General MIDI, and finding instruments by their program.
import { describe, expect, it } from 'vitest';
import type { MenuItem, MenuSub } from '../../src/ui/menuLists';
import { gmMenu } from '../../src/ui/gmMenu';
import { instrumentChoices, instrumentsToChoose } from '../../src/ui/presetMenu';

const item = (label: string): MenuItem => ({ key: label, label, onSelect: () => { /* nothing */ } });
const search = { placeholder: '', empty: '', find: () => [] };

describe('the General MIDI menu', () => {
  it('lists the families in use, in number order, with the program beside a different name', () => {
    const menu = gmMenu([{ gm: 'drums', item: item('My kit') }, { gm: 43, item: item('Low') }, { gm: 41, item: item('violin') }, { gm: 1, item: item('Upright') }], search);
    expect(menu.items.map(f => [f.label, (f as MenuSub).items.map(i => [i.label, (i as MenuItem).hint])])).toEqual([
      ['Piano', [['Upright', '1 · Acoustic Grand Piano']]],
      ['Strings', [['violin', '41'], ['Low', '43 · Cello']]],
      ['Drum kit', [['My kit', 'Drum kit']]],
    ]);
  });
});

describe('searching instruments', () => {
  const found = (q: string) => instrumentsToChoose(instrumentChoices(() => { /* nothing */ })).search().find(q).filter(e => e.kind !== 'head').map(e => e.label);

  it('finds them by the number or name of their program too', () => {
    expect(found('41')).toEqual(['Synth violin']);
    expect(found('harpsichord')).toEqual(['Lute keys']);
    expect(found('synth cello')).toEqual(['Synth cello']);
  });

  it('gives their tooltips the program', () => {
    const tip = instrumentChoices(() => { /* nothing */ }).find(c => c.name === 'Synth violin')!.entry();
    expect(tip.subtitle).toBe('General MIDI 41 · Violin');
  });
});
