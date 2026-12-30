// The tooltip shared by the pads of KIT and the drum editor.
import { expect, it } from 'vitest';
import { drumTip } from '../../src/ui/drumTip';

it('tells a drum’s name, its note and the key that plays it, and nothing of a note without a drum', () => {
  expect(drumTip(43, 'G')).toEqual({ 'data-tip-title': 'High Floor Tom', 'data-tip': expect.stringMatching(/^MIDI note 43, G2\. Key G plays it\. Press to play it\./) });
  expect(drumTip(43)['data-tip']).not.toContain('Key');
  expect(drumTip(20)).toEqual({});
});
