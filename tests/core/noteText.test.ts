// The text of a NOTE: kept with the instrument, and none of its sound.
import { expect, it } from 'vitest';
import { compactPatch } from '../../src/core/compactPatch';
import { MAX_NOTE, withNoteText } from '../../src/core/noteText';
import { sanitize } from '../../src/core/patch';
import { applyPreset, checkPresetState, presetOf } from '../../src/core/modulePresets';
import type { Patch } from '../../src/core/types';

const p: Patch = { modules: [{ id: 'n', type: 'note', params: { width: 14 }, text: 'Play **this**' }, { id: 'x', type: 'note', params: { width: 14 } }], cables: [] };
const text = (q: typeof p, id = 'n') => q.modules.find(m => m.id === id)!.text;

it('is changed on its own module, and taken away when empty', () => {
  const q = withNoteText(p, 'x', 'New');
  expect([text(q), text(q, 'x')]).toEqual(['Play **this**', 'New']);
  expect('text' in withNoteText(p, 'n', '  ').modules[0]).toBe(false);
  expect(text(withNoteText(p, 'n', 'a'.repeat(9999)))).toHaveLength(MAX_NOTE);
});

it('goes through storage, share links and module presets, and only on a NOTE', () => {
  expect(text(sanitize(JSON.parse(JSON.stringify(compactPatch(p))))!)).toBe('Play **this**');
  expect(sanitize({ modules: [{ id: 'v', type: 'vca', params: {}, text: 'x' }, { id: 'n', type: 'note', params: {}, text: 5 }], cables: [] })!.modules.some(m => 'text' in m)).toBe(false);
  expect(text(applyPreset(p, 'x', checkPresetState(presetOf(p.modules[0]))!), 'x')).toBe('Play **this**');
});
