// What a click on the tooltip of an instrument, a song or a module opens: its properties. The tooltip belongs to an element of the
// page, so this is a small value kept in an attribute of it, which names the thing by where it is found. See decision 153.

import type { ShortlistKey } from '../../core/moduleFavourites';

/** A song: the one worked on, an example, or one saved in this browser. */
export type SongRef = { song: 'now' } | { song: 'example' | 'saved'; name: string };
/** An instrument: a built-in one, one saved in this browser, that of a track of the song worked on (the one shown, without an id), or that of a track of any song, by its place in it. */
export type InstrumentRef = { instrument: 'preset' | 'saved'; name: string } | { instrument: 'track'; id?: string } | { instrument: 'in'; of: SongRef; at: number };
/** A module that can be added: a type, or a sub-patch that is saved or in a library, by its key in the Add module panel (core/moduleFavourites.ts). */
export interface ModuleRef { module: ShortlistKey }
/** What a tooltip opens. */
export type TipOpens = SongRef | InstrumentRef | ModuleRef;

/** The attribute that holds it, beside data-tip. */
export const TIP_OPENS = 'data-tip-opens';

/** Marks a control that itself opens properties when it is pressed, so that its tooltip says so. */
export const TIP_PRESS = 'data-tip-press';

/** It as that attribute's value. */
export const tipOpens = (x: TipOpens) => JSON.stringify(x);

/** What the tooltip of an element opens, or null for nothing. */
export function readTipOpens(el: HTMLElement): TipOpens | null {
  const raw = el.getAttribute(TIP_OPENS);
  if (!raw) return null;
  try { return JSON.parse(raw) as TipOpens; } catch { return null; }
}
