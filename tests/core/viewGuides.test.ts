import { expect, it } from 'vitest';
import { keyCaps, shortcutsIn } from '../../src/core/shortcuts';
import { TOOLBARS, type ToolDef } from '../../src/core/toolbars';
import { LAUNCH_SECTION, VIEW_GUIDES } from '../../src/core/viewGuides';

it('documents every tool of every toolbar in some guide', () => {
  const told = VIEW_GUIDES.flatMap(g => g.controls.map(c => c.entries.map(e => e.name)));
  for (const bar of Object.values(TOOLBARS)) for (const tool of bar.items as readonly ToolDef[]) expect(told.some(names => names.includes(tool.name)), `${bar.label}: ${tool.name}`).toBe(true);
});

it('has basics, controls and shortcuts for each view, with nothing told twice', () => {
  for (const g of VIEW_GUIDES) {
    expect(g.usage.length, g.title).toBeGreaterThan(2);
    for (const list of [g.controls, g.keys]) expect(new Set(list.map(x => x.title)).size, g.title).toBe(list.length);
    for (const c of g.controls) expect(new Set(c.entries.map(e => e.name)).size, `${g.title}: ${c.title}`).toBe(c.entries.length);
    for (const k of g.keys) {
      const all = k.entries.flatMap(e => e.keys.map(x => `${x}: ${/drag|click/.test(x) ? e.does : ''}`));
      expect(new Set(all).size, `${g.title}: ${k.title}`).toBe(all.length);
    }
  }
  expect(VIEW_GUIDES.some(g => g.controls.some(c => c.title === LAUNCH_SECTION))).toBe(true);
});

it('names no key outside the shortcuts where there is no keyboard', () => {
  for (const g of VIEW_GUIDES) for (const text of [g.about, ...g.usage, ...g.controls.flatMap(c => c.entries.map(e => e.text))])
    expect(shortcutsIn(text, 'none'), g.title).not.toMatch(/\b(Ctrl|Shift|Alt|Esc|Space|Del)\b|⌘/);
});

it('draws a shortcut as the keys of the keyboard at hand', () => {
  const caps = (keys: string, on: 'pc' | 'mac' | 'none') => keyCaps(keys, on).map(k => (k.cap ? `[${k.text}]` : k.text)).join('');
  expect(caps('Ctrl+Shift+D', 'pc')).toBe('[Ctrl][Shift][D]');
  expect(caps('Ctrl+Shift+D', 'mac')).toBe('[⇧][⌘][D]');
  expect(caps('Ctrl+Y', 'mac')).toBe('[⇧][⌘][Z]');
  expect(caps('Alt+drag', 'mac')).toBe('[⌥]drag');
  expect(caps('Del', 'mac')).toBe('[⌫]');
  expect(caps('Page Up', 'pc')).toBe('[Page Up]');
  expect(caps('Ctrl+C', 'none')).toBe('');
});
