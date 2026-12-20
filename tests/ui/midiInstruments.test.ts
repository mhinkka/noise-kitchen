// Which instruments the dialog for MIDI files offers, and which it starts with.
import { describe, expect, it } from 'vitest';
import { MidiInstruments } from '../../src/ui/midiImport/instruments';
import { instrumentChoices, type InstrumentChoice } from '../../src/ui/presetMenu';

const builtin = instrumentChoices(() => {});

describe('MidiInstruments', () => {
  it('offers something that plays notes for every program and the drums', () => {
    const all = new MidiInstruments(builtin);
    for (let gm = 1; gm <= 128; gm++) expect(all.get(all.nearest(gm))?.gm, `program ${gm}`).toBeDefined();
    expect(all.get(all.nearest(74))?.name).toBe('Flute');
    expect(all.nearest('drums')).toBe('GM drum kit');
  });

  it('prefers the user\'s own instrument for a program, and leaves out those that play no notes', () => {
    const flute = builtin.find(c => c.gm === 74)!;
    const mine: InstrumentChoice = { ...flute, key: 'my:Pipe', name: 'Pipe', mine: true };
    const mute: InstrumentChoice = { ...mine, key: 'my:Mute', value: { modules: [], cables: [] } };
    const all = new MidiInstruments([...builtin, mute, mine]);
    expect(all.nearest(74)).toBe('my:Pipe');
    expect(all.groups[0]).toMatchObject({ label: 'My instruments', choices: [{ key: 'my:Pipe' }] });
  });
});
