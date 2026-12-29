// The entries that copy and paste, for all menus, so that they look, read and are greyed out alike everywhere. What they do is `appClipboard` (appClipboard.ts).
import type { Patch } from '../core/types';
import { appClipboard, only } from './appClipboard';
import type { MenuItem } from './menuLists';
import type { ModMenuItem } from './moduleMenu';

/** Another way to paste, beside the plain one: with links, or with cables. */
export interface PasteVariant { act: string; label: string; tip?: string }

/** The paste entries of a context menu: `paste`, and one with Shift if there is another way. */
export function pasteItems(label: string, tip?: string, variant?: PasteVariant): ModMenuItem[] {
  const disabled = !appClipboard.mayPaste;
  return [{ act: 'paste', label, keys: 'Ctrl+V', tip, disabled }, ...(variant ? [{ ...variant, keys: 'Ctrl+Shift+V', disabled }] : [])];
}

/** What pasting into a recording does, in its editor. */
export const PASTE_INTO = 'Splits the recording here and puts what was copied in between. What follows moves later, but only as far as it must.';

/** The entries that copy a whole song or instrument and paste, in its menu: a group of their own, at its top. goes: what a paste does there. */
const wholeEntries = (noun: string, goes: string, onCopy: () => void, onPaste: () => void): MenuItem[] => [
  { key: 'copy', label: `Copy ${noun}`, title: `Copies the whole ${noun}, with the samples it plays. Paste it here, in another tab or browser, or into a message.`, onSelect: onCopy },
  { key: 'paste', label: 'Paste', title: `Pastes what was copied, also in another tab or browser, or a share link. ${goes} Your browser may ask you first (not with Ctrl+V).`, disabled: !appClipboard.mayPaste, sep: true, onSelect: onPaste },
];

/** Those of the Song menu. */
export const songEntries = (onCopy: () => void, onPaste: () => void) =>
  wholeEntries('song', 'A song opens in place of this one, an instrument or a track goes below the track shown, and clips go to the playhead.', onCopy, onPaste);

/** Those of every menu of instruments. onLoad puts another instrument in place of the one the menu is about. */
export const instrumentEntries = (onCopy: () => void, onLoad: (p: Patch, name: string) => void) =>
  wholeEntries('instrument', 'An instrument takes the place of this one.', onCopy, () => { void appClipboard.fetch(only('instrument', x => onLoad(x.patch, x.name))); });
