// The order in which KIT shows its drums.
import { expect, it } from 'vitest';
import { DRUMS_BY_KIND } from '../../src/core/drumKinds';
import { ALL_DRUMS, drumName } from '../../src/core/rollRows';
import { PAD_LABELS } from '../../src/ui/kit/kitPads';

it('has every drum once, by kind and then by name, and a label for each', () => {
  expect([...DRUMS_BY_KIND].sort((a, b) => a - b)).toEqual(ALL_DRUMS);
  expect(DRUMS_BY_KIND.slice(0, 15).map(drumName)).toEqual(['Acoustic Bass Drum', 'Bass Drum 1', 'Acoustic Snare', 'Electric Snare', 'Hand Clap', 'Side Stick', 'Closed Hi-Hat', 'Open Hi-Hat', 'Pedal Hi-Hat',
    'Hi-Mid Tom', 'High Floor Tom', 'High Tom', 'Low Floor Tom', 'Low Tom', 'Low-Mid Tom']);
  expect(DRUMS_BY_KIND.slice(22, 26).map(drumName)).toEqual(['High Agogo', 'Low Agogo', 'High Bongo', 'Low Bongo']);
  expect(ALL_DRUMS.filter(d => !PAD_LABELS[d])).toEqual([]);
});
