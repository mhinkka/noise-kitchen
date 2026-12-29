import { expect, it } from 'vitest';
import { shortcutFor, shortcutsIn } from '../../src/core/shortcuts';

it('writes the shortcut of a menu entry for the keyboard at hand', () => {
  const all = ['Ctrl+S', 'Ctrl+Shift+D', 'Alt+←', 'Del', 'Ctrl+Enter', 'Q', 'Double-click', undefined];
  expect(all.map(k => shortcutFor(k, 'pc'))).toEqual(all);
  expect(all.map(k => shortcutFor(k, 'mac'))).toEqual(['⌘S', '⇧⌘D', '⌥←', '⌫', '⌘Enter', 'Q', 'Double-click', undefined]);
  expect(all.map(k => shortcutFor(k, 'none'))).toEqual([undefined, undefined, undefined, undefined, undefined, undefined, 'Double-click', undefined]);
});

it('writes those in a text for a Mac, and leaves other words alone', () => {
  expect(shortcutsIn('Undo (Ctrl+Z). Redo (Ctrl+Y).', 'mac')).toBe('Undo (⌘Z). Redo (⇧⌘Z).');
  expect(shortcutsIn('Hold Ctrl to copy it, unless you hold Alt.', 'mac')).toBe('Hold ⌘ to copy it, unless you hold Option.');
  expect(shortcutsIn('Shift+click for all, Ctrl+Shift+V with links', 'mac')).toBe('Shift+click for all, ⇧⌘V with links');
  expect(shortcutsIn('Alt guitar, A+B', 'mac')).toBe('Alt guitar, A+B');
});

it('leaves those in brackets out where there is no keyboard', () => {
  expect(shortcutsIn('Undo: Add VCO (Ctrl+Z). Hold for all steps.', 'none')).toBe('Undo: Add VCO. Hold for all steps.');
  expect(shortcutsIn('Lead (copy) is saved.', 'none')).toBe('Lead (copy) is saved.');
});
