// MIDI devices the app knows, and messages in words.
import { describe, expect, it } from 'vitest';
import { deviceFor } from '../../src/core/midiDevices';
import { describeMidi, isNoteOff, isNoteOn } from '../../src/core/midiMessage';

describe('midi devices', () => {
  it('knows a MiniLab 3 by its port, and listens only to the port that is played', () => {
    expect(deviceFor('Minilab3 MIDI').name).toBe('MiniLab 3');
    const on = (p: string) => deviceFor(p).listens;
    expect(['Minilab3 MIDI', 'Minilab3 DIN THRU', 'Minilab3 MCU/HUI', 'Minilab3 ALV'].map(on)).toEqual([true, false, false, false]);
    // As Windows names them, for playing and for sending the tempo
    expect(['Minilab3', 'MIDIIN2 (Minilab3)', 'MIDIIN3 (Minilab3)', 'MIDIIN4 (Minilab3)'].map(on)).toEqual([true, false, false, false]);
    expect(['Minilab3', 'MIDIOUT2 (Minilab3)', 'MIDIOUT4 (Minilab3)'].map(p => deviceFor(p).followsClock)).toEqual([true, false, false]);
  });
  it('takes any other device as it is, listening to all its ports', () => {
    const d = deviceFor('Some Keyboard MCU');
    expect([d.name, d.listens, d.controlName([0xb0, 74, 1])]).toEqual(['Some Keyboard MCU', true, undefined]);
  });
  it('names the controls of a MiniLab 3', () => {
    const d = deviceFor('Minilab3 MIDI'), name = (...m: number[]) => d.controlName(m);
    expect([name(0xb0, 74, 5), name(0xb0, 16, 5), name(0xb0, 17, 5), name(0x99, 36, 9), name(0x99, 44, 9), name(0x90, 60, 9), name(0xb0, 114, 65)])
      .toEqual(['Knob 1', 'Knob 8', 'Fader 4', 'Pad 1', 'Pad 1, bank B', undefined, 'Main knob']);
  });
  it('turns the controls of a MiniLab 3 into what they ask for, in both its modes', () => {
    const d = deviceFor('Minilab3 MIDI'), cc = (n: number, v: number) => d.action([0xb0, n, v]);
    expect([cc(74, 127), cc(86, 127)]).toEqual([{ kind: 'knob', index: 0, value: 1 }, { kind: 'knob', index: 0, value: 1 }]);
    expect([cc(17, 0), cc(31, 0)]).toEqual([{ kind: 'fader', index: 3, value: 0 }, { kind: 'fader', index: 3, value: 0 }]);
    expect([cc(28, 62), cc(112, 65)]).toEqual([{ kind: 'browse', steps: -2, shift: false }, { kind: 'browse', steps: 1, shift: true }]);
    expect([cc(118, 127), cc(118, 0), cc(107, 127), cc(107, 0)]).toEqual([{ kind: 'choose' }, { kind: 'none' }, { kind: 'transport', button: 'play' }, { kind: 'none' }]);
    expect([cc(9, 127), cc(27, 127)]).toEqual([{ kind: 'none' }, { kind: 'none' }]); // Shift
    expect([cc(1, 5), cc(64, 127), d.action([0x90, 74, 5]), deviceFor('Other').action([0xb0, 74, 5])]).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('explains the part each message comes from', () => {
    const part = (port: string) => (...m: number[]) => deviceFor(port).partOf(m)?.name;
    const mini = part('Minilab3 MIDI'), other = part('Other');
    expect([mini(0x90, 60, 9), mini(0x99, 36, 9), mini(0xb0, 74, 9), mini(0xb0, 82, 9), mini(0xb0, 118, 127), mini(0xb0, 118, 0), mini(0xb0, 1, 9), mini(0xb0, 107, 127), mini(0xb0, 64, 127), mini(0xb0, 27, 127)])
      .toEqual(['Keys', 'Pads', 'Eight knobs', 'Four faders', 'Main knob', 'Main knob', 'Touch strips', 'Transport pads', 'Sustain pedal', undefined]);
    expect([other(0x90, 60, 9), other(0x99, 36, 9), other(0xe0, 0, 9), other(0xb0, 64, 9), other(0xb0, 74, 9), other(0xb0, 123, 0)])
      .toEqual(['Keys', 'Pads', 'Pitch and modulation wheels', 'Sustain pedal', 'Knobs and sliders', undefined]);
  });
  it('tells pads from keys by the channel, and leaves controls alone', () => {
    for (const d of [deviceFor('Minilab3 MIDI'), deviceFor('Other')])
      expect([[0x99, 36, 9], [0x89, 36, 0], [0xa9, 36, 9], [0x90, 36, 9], [0xb9, 74, 9]].map(m => d.isPad(m))).toEqual([true, true, true, false, false]);
  });
});

describe('midi messages', () => {
  it('takes a note without velocity as a release', () => {
    expect([isNoteOn([0x90, 60, 0]), isNoteOff([0x90, 60, 0]), isNoteOn([0x90, 60, 1]), isNoteOff([0x80, 60, 9])]).toEqual([false, true, true, true]);
  });
  it('puts them in words', () => {
    expect(describeMidi([0x99, 36, 100])).toBe('C2 played, velocity 100, channel 10');
    expect(describeMidi([0xb0, 74, 64])).toBe('CC 74 = 64, channel 1');
    expect(describeMidi([0xe0, 0, 64])).toBe('Pitch bend 0, channel 1');
  });
});
