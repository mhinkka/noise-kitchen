// The tooltip shared by the pads of KIT and the drum editor.
import { expect, it } from 'vitest';
import { noteName } from '../../src/core/params';
import { drumNameTip, drumTip } from '../../src/ui/drumTip';

/** A kit whose drums are all called so. */
const kit = (name: string, missing = false) => ({ name: () => name, missing: () => missing });

it('tells a drum’s name, its note and the key that plays it, and nothing of a note without a drum', () => {
  expect(drumTip(43, 'G')).toEqual({ 'data-tip-title': 'High Floor Tom', 'data-tip': expect.stringMatching(/^MIDI note 43, G2\. Key G plays it\. Press to play it\./) });
  expect(drumTip(43)['data-tip']).not.toContain('Key');
  expect(drumTip(56, undefined, undefined, kit('Hand Clap'))).toMatchObject({ 'data-tip-title': 'Hand Clap', 'data-tip': expect.stringMatching(/^In place of Cowbell\. MIDI note 56/) });
  expect(drumTip(56, undefined, undefined, kit('Cowbell', true))['data-tip']).toMatch(/^Its sample is not in this browser, so it has its own sound\. MIDI/);
  expect(drumTip(20)).toEqual({});
  expect(drumNameTip(56)).toEqual({ 'data-tip-title': 'Cowbell', 'data-tip': `MIDI note 56, ${noteName(-4)}.` });
  expect(drumNameTip(56, 'Door')).toEqual({ 'data-tip-title': 'Door', 'data-tip': `In place of Cowbell. MIDI note 56, ${noteName(-4)}.` });
});
