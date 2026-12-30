// How keyboard shortcuts are written for the keyboard at hand. The code names them as on a PC, as Ctrl+S; a Mac has ⌘ in place of Ctrl and signs of
// its own for the other keys, and where there is no keyboard none are told. The keys themselves work with Ctrl and ⌘ alike, everywhere.

/** The keyboard at hand: a PC's, one of an Apple device, or none. */
export type KeyboardKind = 'pc' | 'mac' | 'none';

/** The keys of a shortcut held down while another is pressed. */
const HELD = '(?:Ctrl|Shift|Alt)\\+';
/** A shortcut as a menu shows it, unlike what is done with a mouse, such as Double-click. */
const SHORTCUT = new RegExp(`^(?:${HELD})*(?:.|Del|Enter|Space|Esc)$`, 'u');
/** A shortcut in brackets after what it does. */
const ASIDE = /\s*\((?:(?=[^()]*\b(?:Ctrl|Shift|Alt)\b)[^()]*|Esc|Space|Enter|Del)\)/g;

/** The signs of a Mac for the keys held, in the order that its menus have them. */
const onMac = (held: string) => (held.includes('Alt') ? '⌥' : '') + (held.includes('Shift') ? '⇧' : '') + (held.includes('Ctrl') ? '⌘' : '');

/** What a menu shows beside an entry with a shortcut, or undefined for nothing. */
export function shortcutFor(keys: string | undefined, on: KeyboardKind): string | undefined {
  if (!keys || on === 'pc') return keys;
  if (on === 'none') return SHORTCUT.test(keys) ? undefined : keys;
  return keys === 'Del' ? '⌫' : shortcutsIn(keys, on);
}

/** A text that may name shortcuts, such as a tooltip, as it reads for a keyboard. Without one, those in brackets are left out: write them so where the text goes on without them. */
export function shortcutsIn(text: string, on: KeyboardKind): string {
  if (on === 'pc') return text;
  if (on === 'none') return text.replace(ASIDE, '');
  return text.replace(/\bCtrl\+Y\b/g, 'Ctrl+Shift+Z') // how a Mac does things again
    .replace(new RegExp(`\\b(?:${HELD})+(?=\\S)`, 'g'), held => (/Ctrl|Alt/.test(held) ? onMac(held) : held))
    .replace(/\bCtrl\b/g, '⌘').replace(/\b([Hh]old|[Ww]ith) Alt\b/g, '$1 Option');
}

/** The keys of a Mac that have another sign. */
const MAC_CAPS: Readonly<Record<string, string>> = { Ctrl: '⌘', Shift: '⇧', Alt: '⌥', Del: '⌫', Backspace: '⌫' };
/** The order in which a Mac names the keys held. */
const MAC_ORDER = ['Alt', 'Shift', 'Ctrl'];

/** One part of a shortcut. cap: whether it is a key, rather than something done with the mouse. */
export interface KeyPart { text: string; cap: boolean }

/** A shortcut as the keys to draw, for the keyboard at hand: `Ctrl+Shift+D`, or `Alt+drag`, where what is in small letters is no key. None without a keyboard. */
export function keyCaps(keys: string, on: KeyboardKind): readonly KeyPart[] {
  if (on === 'none') return [];
  const parts = (on === 'mac' && keys === 'Ctrl+Y' ? 'Ctrl+Shift+Z' : keys).split('+');
  const held = parts.slice(0, -1), last = parts[parts.length - 1];
  const all = on === 'mac' ? [...held.sort((a, b) => MAC_ORDER.indexOf(a) - MAC_ORDER.indexOf(b)), last].map(k => MAC_CAPS[k] ?? k) : parts;
  return all.map(text => ({ text, cap: !/^[a-z]{2}/.test(text) }));
}
