// Why MIDI devices cannot be used, for the tooltips of what needs them.
import { expect, it } from 'vitest';
import { midiTrouble } from '../../src/ui/midi';

it('says why only when MIDI is known not to work', () => {
  for (const state of ['idle', 'asking', 'open'] as const) expect(midiTrouble(state)).toBeNull();
  expect(midiTrouble('none')).toContain('has no MIDI');
  expect(midiTrouble('refused')).toContain('Try again');
});
